import "server-only";
import { clock, toWhen } from "@/features/cab-booking/rules";
import { getDb } from "@/server/db/prisma";
import { isCashfreeOn } from "@/server/payments/cashfree";
import { jobId, type EmailType } from "@/server/queue/jobs";
import { addJob } from "@/server/queue/queues";
import { queueCancelRequestEmail } from "./cancel-request.service";
import { PROBLEM_EMAILS } from "./problem-emails";
import { reconcileUnpaid } from "./reconcile";

/**
 * The booking jobs the worker runs (BOOKING_AND_PAYMENT.md 7c, phase 4): expiring an
 * unpaid hold on time, and the sweep, the safety net for anything Redis missed.
 *
 * Neither is needed for correctness: an unpaid hold past `holdUntil` already counts as
 * free (step 2), and the database is the truth. They keep the statuses honest and make
 * sure no confirmed booking is left without its emails.
 */

/** Run the expiry a few seconds after the hold ends, so it never runs a moment too early. */
const EXPIRE_GRACE_MS = 5_000;

/** Queues the expiry of a new booking's hold. Never throws (Redis down → the sweep does it). */
export async function scheduleHoldExpiry(ref: string, holdUntil: Date): Promise<void> {
  const delay = Math.max(0, holdUntil.getTime() - clock()) + EXPIRE_GRACE_MS;
  await addJob("bookings", "expire-hold", { ref }, { jobId: jobId("expire-hold", ref), delay });
}

/** Marks one booking `expired` if it is still unpaid and its hold has ended. */
export async function expireHold(ref: string): Promise<string> {
  const { count } = await getDb().booking.updateMany({
    where: { ref, status: "pending_payment", holdUntil: { lte: new Date(clock()) } },
    data: { status: "expired" },
  });
  return count ? "expired" : "nothing to do (paid, cancelled, already expired or still on hold)";
}

/** Decided 8 Dec 2026: an email counts as missing only once its booking was confirmed this long ago. */
const EMAIL_GRACE_MS = 5 * 60_000;
/** At most this many bookings per sweep, so one sweep never runs long. The next one does the rest. */
const SWEEP_BATCH = 100;

const CONFIRMATION_EMAILS: EmailType[] = ["booking_confirmed_customer", "booking_new_office"];

/**
 * Every 5 minutes (registered by the worker):
 * 1. Unpaid bookings whose hold ended → `expired` (covers expiry jobs lost while Redis was down).
 * 2. Confirmed bookings, confirmed over 5 minutes ago with the trip still ahead, whose emails
 *    were never sent → queue them again. An email marked `failed` (all 5 tries used) is left
 *    for the office to see; `skipped` ones stay skipped.
 * 3. Payments flagged for the office (paid late, paid twice…) over 5 minutes ago whose
 *    alert emails were never sent → queue them again.
 *    The same for a customer's cancel request whose email was never sent.
 * 4. Unpaid bookings with a Cashfree order (on hold, or whose hold ended in the last hour)
 *    → ask Cashfree, in case a webhook was lost. Runs first, so a booking paid without a
 *    webhook is confirmed before step 1 could mark it expired.
 * 5. Confirmed trips whose last day has passed (India time) → `completed` (decided 9 Dec 2026;
 *    the office can also do it earlier by hand). Only the label changes: no money, no email.
 */
export async function runSweep(): Promise<string> {
  const db = getDb();
  const reconciled = isCashfreeOn() ? await reconcileUnpaid() : "Cashfree off";
  const now = clock();

  const expired = await db.booking.updateMany({
    where: { status: "pending_payment", holdUntil: { lte: new Date(now) } },
    data: { status: "expired" },
  });

  const confirmed = await db.booking.findMany({
    where: {
      status: "confirmed",
      confirmedAt: { lte: new Date(now - EMAIL_GRACE_MS) },
      pickupDate: { gte: toWhen(new Date(now)).date },
    },
    select: { ref: true, emails: { select: { type: true, status: true } } },
    orderBy: { confirmedAt: "asc" },
    take: SWEEP_BATCH * 5,
  });

  let queued = 0;
  let bookings = 0;
  for (const b of confirmed) {
    const missing = CONFIRMATION_EMAILS.filter((type) => {
      const status = b.emails.find((e) => e.type === type)?.status;
      return status === undefined || status === "pending";
    });
    if (!missing.length) continue;
    if (++bookings > SWEEP_BATCH) break;
    for (const type of missing) {
      // A job still waiting to retry keeps its id, so this adds nothing; a finished one
      // (failed, e.g. taken by an out-of-date worker) is replaced so it really runs again.
      if (await addJob("emails", "send", { type, ref: b.ref }, { jobId: jobId(type, b.ref), replaceFinished: true })) queued++;
    }
  }

  // Payment alerts. Not limited to future trips: the money still has to be sorted out.
  const flagged = await db.payment.findMany({
    where: { problemKind: { not: null }, updatedAt: { lte: new Date(now - EMAIL_GRACE_MS) } },
    select: { problemKind: true, booking: { select: { ref: true, emails: { select: { type: true, status: true } } } } },
    orderBy: { updatedAt: "desc" },
    take: SWEEP_BATCH,
  });
  for (const p of flagged) {
    for (const type of PROBLEM_EMAILS[p.problemKind!]) {
      const status = p.booking.emails.find((e) => e.type === type)?.status;
      if (status !== undefined && status !== "pending") continue;
      if (await addJob("emails", "send", { type, ref: p.booking.ref }, { jobId: jobId(type, p.booking.ref), replaceFinished: true })) queued++;
    }
  }

  // Cancel requests whose email never went out (the queue was down when the customer asked).
  const asked = await db.booking.findMany({
    where: { status: "confirmed", cancelRequestedAt: { lte: new Date(now - EMAIL_GRACE_MS) }, emails: { some: { type: "cancel_request_office", status: "pending" } } },
    select: { ref: true, cancelRequestedAt: true },
    take: SWEEP_BATCH,
  });
  for (const b of asked) if (await queueCancelRequestEmail(b.ref, b.cancelRequestedAt!, true)) queued++;

  const completed = await completeFinishedTrips(new Date(now));

  return `${reconciled}; expired ${expired.count}, completed ${completed}, emails queued ${queued}`;
}

/** Confirmed trips whose last day (round trips: the return day) is before today, India time. */
async function completeFinishedTrips(now: Date): Promise<number> {
  const db = getDb();
  const today = toWhen(now).date;
  // The pickup day is the first day, so only bookings picked up before today can be finished.
  const candidates = await db.booking.findMany({
    where: { status: "confirmed", pickupDate: { lt: today } },
    select: { id: true, pickupDate: true, details: true },
    take: SWEEP_BATCH,
  });
  const finished = candidates
    .filter((b) => {
      const days = (b.details as { days?: string[] }).days ?? [b.pickupDate];
      return days.every((d) => d < today);
    })
    .map((b) => b.id);
  if (!finished.length) return 0;
  const { count } = await db.booking.updateMany({
    where: { id: { in: finished }, status: "confirmed" },
    data: { status: "completed", statusNote: "Completed automatically the day after the trip." },
  });
  return count;
}
