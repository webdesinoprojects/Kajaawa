import "server-only";
import { getFreshContact } from "@/features/settings/server/settings.service";
import { getDb } from "@/server/db/prisma";
import { getEmailClient } from "@/server/email/client";
import { sendEmail, type EmailMessage } from "@/server/email/send-email";
import type { PaymentProblem } from "@/generated/prisma/client";
import {
  bookingConfirmedEmail,
  cancelRequestOfficeEmail,
  newBookingOfficeEmail,
  paymentCheckOfficeEmail,
  paymentExtraCustomerEmail,
  paymentExtraOfficeEmail,
  paymentLateCustomerEmail,
  paymentLateOfficeEmail,
  type BookingEmailData,
  type ProblemPayment,
} from "@/server/email/templates/booking";
import { jobId, type EmailType } from "@/server/queue/jobs";
import { addJob } from "@/server/queue/queues";
import type { CabBookingDetails } from "../bookings.schema";

/**
 * The booking emails, sent by the job worker (BOOKING_AND_PAYMENT.md 7c, phase 3).
 *
 * Exactly once, in three layers:
 * 1. Job id `<type>.<ref>`: adding the same email again while it is in Redis is a no-op.
 * 2. `email_logs` (one row per booking and type): checked before sending, so a job that
 *    runs again later (the sweep, a re-add) sees "sent" and stops.
 * 3. Resend's idempotency key (same id, 24 hours): if the worker dies after Resend sent
 *    the email but before the row says "sent", the retry is not sent twice.
 */

const CONFIRMATION_EMAILS: EmailType[] = ["booking_confirmed_customer", "booking_new_office"];

/**
 * Queues the confirmation emails. Never throws: if Redis is down the booking stays
 * confirmed, and the sweep (phase 4) queues what is missing.
 */
export async function queueConfirmationEmails(ref: string): Promise<void> {
  await Promise.all(CONFIRMATION_EMAILS.map((type) => addJob("emails", "send", { type, ref }, { jobId: jobId(type, ref) })));
}

/** Which payment problems each payment email is about (BOOKING_AND_PAYMENT.md 7d). */
const PROBLEM_KINDS: Partial<Record<EmailType, PaymentProblem[]>> = {
  payment_late_office: ["late_cab_gone"],
  payment_late_customer: ["late_cab_gone"],
  payment_extra_office: ["extra_payment"],
  payment_extra_customer: ["extra_payment"],
  payment_check_office: ["amount_mismatch", "cancelled_booking"],
};

type Office = { phone: string; whatsapp: string; email: string };

function buildMessage(type: EmailType, b: BookingEmailData, p: ProblemPayment | null, office: Office | null): EmailMessage {
  const need = <T,>(v: T | null): T => {
    if (v === null) throw new PermanentEmailError(`Missing data for ${type}.`);
    return v;
  };
  switch (type) {
    case "booking_confirmed_customer":
      return bookingConfirmedEmail(b, need(office));
    case "booking_new_office":
      return newBookingOfficeEmail(b);
    case "payment_late_office":
      return paymentLateOfficeEmail(b, need(p));
    case "payment_late_customer":
      return paymentLateCustomerEmail(b, need(p), need(office));
    case "payment_extra_office":
      return paymentExtraOfficeEmail(b, need(p));
    case "payment_extra_customer":
      return paymentExtraCustomerEmail(b, need(p), need(office));
    case "payment_check_office":
      return paymentCheckOfficeEmail(b, need(p));
    case "cancel_request_office":
      return cancelRequestOfficeEmail(b);
  }
}

/** A failure that retrying won't fix (the booking was deleted). The worker gives up at once. */
export class PermanentEmailError extends Error {}

/**
 * Sends one booking email unless it was already sent. Returns what happened; throws when
 * the send failed, so the queue tries again (`lastTry`: this was the last one).
 */
export async function sendBookingEmail(type: EmailType, ref: string, { lastTry, resend }: { lastTry: boolean; resend?: string }): Promise<string> {
  const db = getDb();
  const b = await db.booking.findUnique({ where: { ref } });
  if (!b) throw new PermanentEmailError(`No booking ${ref}.`);

  const key = { bookingId_type: { bookingId: b.id, type } };
  const log = await db.emailLog.findUnique({ where: key, select: { status: true } });
  if (log?.status === "sent") return "already sent";

  // Read fresh: the booking may have changed since the job was added. Each email still
  // has to fit: a confirmation needs a confirmed booking; a payment alert needs its payment.
  const kinds = PROBLEM_KINDS[type];
  const problem = kinds
    ? await db.payment.findFirst({
        where: { bookingId: b.id, problemKind: { in: kinds } },
        orderBy: { createdAt: "desc" },
        select: { cfPaymentId: true, amount: true, method: true, paidAt: true, problem: true },
      })
    : null;
  const skipReason = kinds
    ? problem
      ? null
      : "No payment with this problem"
    : (b.status !== "confirmed" && b.status !== "completed") || !b.confirmedAt
      ? `Booking is ${b.status}`
      : type === "cancel_request_office" && (b.status !== "confirmed" || !b.cancelRequestedAt)
        ? "No open cancel request"
        : null;
  if (skipReason) {
    await db.emailLog.upsert({
      where: key,
      create: { bookingId: b.id, type, status: "skipped", recipient: "", lastError: skipReason },
      update: { status: "skipped", lastError: skipReason },
    });
    return `skipped (${skipReason.toLowerCase()})`;
  }

  const client = getEmailClient();
  if (!client) throw new Error("Email is not set up (RESEND_API_KEY, EMAIL_FROM, ADMIN_EMAIL in .env.local).");

  const data: BookingEmailData = { ...b, details: b.details as CabBookingDetails };
  const pay: ProblemPayment | null = problem ? { ...problem, amount: Number(problem.amount) } : null;
  const toOffice = type.endsWith("_office");
  const office = toOffice ? null : (await getFreshContact()).details;
  const message = buildMessage(type, data, pay, office);
  const to = toOffice ? client.bookingEmails : [b.email];
  // Office emails: Reply goes to the customer. Customer emails: Reply goes to the office.
  const replyTo = toOffice ? b.email : office?.email;

  const recipient = to.join(", ");
  await db.emailLog.upsert({
    where: key,
    create: { bookingId: b.id, type, recipient, attempts: 1 },
    update: { recipient, status: "pending", attempts: { increment: 1 } },
  });

  const result = await sendEmail({ ...message, to, replyTo, idempotencyKey: resend ? jobId(type, ref, resend) : jobId(type, ref) });
  if (result.status === "sent") {
    await db.emailLog.update({ where: key, data: { status: "sent", providerId: result.id, sentAt: new Date(), lastError: null } });
    return `sent ${result.id}`;
  }

  // Resend already sent an email with this key in the last 24 hours (the content changed a
  // little since, e.g. the office phone number): it went out, so count it as sent. Retrying
  // could never succeed, and sending again would be a duplicate.
  if (result.status === "failed" && result.reason.startsWith("invalid_idempotent_request")) {
    await db.emailLog.update({ where: key, data: { status: "sent", sentAt: new Date(), lastError: "Resend: already sent with this key earlier (content changed since)" } });
    return "already sent earlier (Resend idempotency key)";
  }

  const reason = result.status === "failed" ? result.reason : "Email is not set up.";
  await db.emailLog.update({ where: key, data: { status: lastTry ? "failed" : "pending", lastError: reason.slice(0, 500) } });
  throw new Error(reason);
}
