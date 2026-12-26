import "server-only";
import { z } from "zod";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { recordAudit } from "@/features/audit/server/audit.service";
import { clock } from "@/features/cab-booking/rules";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { jobId } from "@/server/queue/jobs";
import { addJob } from "@/server/queue/queues";
import { ApiError } from "@/server/utils/api-error";
import type { AdminBooking } from "../bookings-admin.types";
import { getBooking } from "./bookings-admin.service";

/**
 * What the office can do to a booking (BOOKING_AND_PAYMENT.md 7e, phase 3). Needs
 * `cab_enquiries:edit`. Every change goes into History.
 *
 * Decided 9 Dec 2026:
 * - confirmed → completed; confirmed → cancelled; waiting for payment → cancelled.
 * - Nothing marks a booking paid or confirmed (only Cashfree does); an expired booking
 *   can't be brought back. Completed and cancelled are final.
 * - Cancelling frees the cab at once. Refunds are made by hand in Cashfree until step 6,
 *   and the customer isn't emailed automatically yet.
 */

const NOTE_MAX = 2000;
const version = z.string().min(1, "Missing version. Reload the page.");

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete"), version }),
  z.object({ action: z.literal("cancel"), version, reason: z.string().trim().min(3, "Say briefly why (at least 3 characters).").max(500, "At most 500 characters.") }),
  // The customer asked to cancel and the office keeps the booking; they can ask again.
  z.object({ action: z.literal("keep"), version }),
  z.object({ action: z.literal("note"), version, adminNote: z.string().trim().max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters.`) }),
  z.object({
    action: z.literal("handle-payment"),
    cfPaymentId: z.string().trim().min(1).max(40),
    note: z.string().trim().min(3, "Say what was done (at least 3 characters).").max(500, "At most 500 characters."),
  }),
  z.object({
    action: z.literal("resend-email"),
    type: z.enum(["booking_confirmed_customer", "booking_new_office", "payment_late_office", "payment_late_customer", "payment_extra_office", "payment_extra_customer", "payment_check_office", "cancel_request_office"]),
  }),
]);

const PROBLEM_NAMES = { late_cab_gone: "paid late, cab gone", extra_payment: "paid twice", amount_mismatch: "amount doesn't match", cancelled_booking: "paid for a cancelled booking" } as const;

const STALE = "Someone changed this booking a moment ago. Reload the page to see the latest, then try again.";

export async function actOnBooking(user: SessionUser, rawRef: string, raw: unknown): Promise<AdminBooking> {
  if (!hasPermission(user, "cab_enquiries:edit")) throw ApiError.forbidden();
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  const input = parsed.data;

  const before = await getBooking(user, rawRef); // 404 for an unknown ref
  const db = getDb();
  const target = { type: "booking" as const, id: before.id, label: before.ref };
  const now = new Date(clock());
  const sameVersion = (v: string) => ({ id: before.id, updatedAt: new Date(v) });

  switch (input.action) {
    case "complete": {
      if (before.status !== "confirmed") throw ApiError.conflict("Only a confirmed booking can be marked completed.");
      const { count } = await db.booking.updateMany({ where: { ...sameVersion(input.version), status: "confirmed" }, data: { status: "completed" } });
      if (!count) throw ApiError.conflict(STALE);
      await recordAudit(user, { action: "booking.update", target, changes: [{ field: "status", before: "confirmed", after: "completed" }] });
      break;
    }

    case "cancel": {
      // "Waiting" = unpaid and still holding its cab; an unpaid one past its hold is already expired.
      const waiting = before.status === "pending_payment" && new Date(before.holdUntil) > now;
      if (before.status !== "confirmed" && !waiting) {
        throw ApiError.conflict(before.status === "pending_payment" || before.status === "expired" ? "This booking already expired; its cab is free." : `A ${before.status} booking can't be cancelled.`);
      }
      const { count } = await db.booking.updateMany({
        where: { ...sameVersion(input.version), status: before.status === "confirmed" ? "confirmed" : "pending_payment" },
        data: { status: "cancelled", cancelledAt: now, statusNote: `Cancelled by ${user.name}: ${input.reason}`.slice(0, 500) },
      });
      if (!count) throw ApiError.conflict(STALE);
      await recordAudit(user, {
        action: "booking.update",
        target,
        changes: [
          { field: "status", before: before.status === "confirmed" ? "confirmed" : "waiting for payment", after: "cancelled" },
          { field: "reason", before: null, after: input.reason },
        ],
      });
      break;
    }

    case "keep": {
      if (before.status !== "confirmed" || !before.cancelRequest) throw ApiError.conflict("There's no open cancel request on this booking.");
      const { count } = await db.booking.updateMany({ where: { ...sameVersion(input.version), status: "confirmed" }, data: { cancelRequestedAt: null, cancelRequestReason: null } });
      if (!count) throw ApiError.conflict(STALE);
      await recordAudit(user, { action: "booking.update", target, changes: [{ field: "cancel request", before: before.cancelRequest.reason || "asked, no reason given", after: "booking kept" }] });
      break;
    }

    case "note": {
      const next = input.adminNote || null;
      if (next === before.adminNote) break;
      const { count } = await db.booking.updateMany({ where: sameVersion(input.version), data: { adminNote: next } });
      if (!count) throw ApiError.conflict(STALE);
      await recordAudit(user, { action: "booking.update", target, changes: [{ field: "team note", before: before.adminNote, after: next }] });
      break;
    }

    case "handle-payment": {
      const pay = before.payments.find((p) => p.cfPaymentId === input.cfPaymentId);
      if (!pay?.problemKind) throw ApiError.notFound("No payment problem with this id on this booking.");
      if (pay.handled) throw ApiError.conflict(`Already marked as handled by ${pay.handled.by ?? "someone"}.`);
      const { count } = await db.payment.updateMany({
        where: { cfPaymentId: input.cfPaymentId, bookingId: before.id, handledAt: null },
        data: { handledAt: now, handledById: user.id, handledByName: user.name.slice(0, 80), handledNote: input.note },
      });
      if (!count) throw ApiError.conflict("Someone marked it as handled a moment ago. Reload the page.");
      await recordAudit(user, { action: "booking.update", target, changes: [{ field: "payment problem", before: PROBLEM_NAMES[pay.problemKind], after: `handled: ${input.note}` }] });
      break;
    }

    case "resend-email": {
      const email = before.emails.find((e) => e.type === input.type);
      if (!email) throw ApiError.notFound("This email was never sent for this booking.");
      if (email.status === "pending") throw ApiError.conflict("This email is being sent right now.");
      if (email.status !== "failed") throw ApiError.conflict(email.status === "sent" ? "This email was already sent." : "This email no longer fits the booking (e.g. it was cancelled), so it isn't sent.");
      // Marked "sending" first, so the worker (which reads it) can't finish before we write it.
      const key = { bookingId_type: { bookingId: before.id, type: input.type } };
      await db.emailLog.update({ where: key, data: { status: "pending", lastError: null } });
      const stamp = `r${now.getTime()}`;
      // A new job id and a new Resend key: a real new attempt, not a repeat of the failed one.
      const queued = await addJob("emails", "send", { type: input.type, ref: before.ref, resend: stamp }, { jobId: jobId(input.type, before.ref, stamp) });
      if (!queued) {
        await db.emailLog.update({ where: key, data: { status: "failed", lastError: "Couldn't queue it again (the job queue is down). Try again later." } });
        throw ApiError.serviceUnavailable("The email queue isn't reachable right now. Please try again in a minute.");
      }
      await recordAudit(user, { action: "booking.update", target, changes: [{ field: "email", before: "failed", after: `sent again: ${input.type}` }] });
      break;
    }
  }

  return getBooking(user, before.ref);
}
