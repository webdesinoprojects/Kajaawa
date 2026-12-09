import "server-only";
import { clock, toWhen } from "@/features/cab-booking/rules";
import { getDb } from "@/server/db/prisma";
import { queueConfirmationEmails } from "./booking-emails";

/**
 * Turns a paid booking into `confirmed` (BOOKING_AND_PAYMENT.md 7c, phase 2).
 *
 * Called today by the local command `npm run booking:confirm -- <ref>`, and in step 4 by
 * the verified Cashfree webhook. There is no web address that calls it on its own, so the
 * browser can never confirm a booking.
 *
 * Safe to call any number of times: only a `pending_payment` booking still inside its
 * hold changes; a confirmed one is reported as already confirmed and nothing changes.
 *
 * Decided 8 Dec 2026:
 * - A booking whose hold ran out is **refused** for now. Step 4 handles a late payment
 *   (decision D8: confirm if the cab is still free, otherwise refund).
 * - No History (audit) entry: that log is for staff actions. The booking's own
 *   `confirmedAt` (and from step 4 its payment) records it.
 */

type Confirmed = {
  ref: string;
  name: string;
  total: number;
  payNow: number;
  balance: number;
  pickupDate: string;
  pickupTime: string;
  fromPlace: string;
  toPlace: string;
  confirmedAt: Date;
};

export type ConfirmResult =
  | { outcome: "confirmed"; booking: Confirmed }
  | { outcome: "already_confirmed"; booking: Confirmed }
  | { outcome: "refused"; reason: string };

const select = {
  ref: true,
  name: true,
  status: true,
  total: true,
  payNow: true,
  balance: true,
  pickupDate: true,
  pickupTime: true,
  fromPlace: true,
  toPlace: true,
  holdUntil: true,
  confirmedAt: true,
  cancelledAt: true,
} as const;

/** "12 Dec 2026, 10:15" in India time. */
function indiaTime(d: Date): string {
  const { date, time } = toWhen(d);
  const [y, m, day] = date.split("-");
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  return `${Number(day)} ${month} ${y}, ${time}`;
}

/**
 * `paymentId`: the `payments` row that paid for it (from the webhook or the sweep). It
 * is saved on the booking, so any other successful payment is recognised as an extra one.
 */
export async function confirmBooking(ref: string, { paymentId }: { paymentId?: string } = {}): Promise<ConfirmResult> {
  const db = getDb();
  const now = new Date(clock());

  // One statement, so the hold can't run out between the check and the change.
  const changed = await db.booking.updateMany({
    where: { ref, status: "pending_payment", holdUntil: { gt: now } },
    data: { status: "confirmed", confirmedAt: now, ...(paymentId ? { paidPaymentId: paymentId } : {}) },
  });

  const b = await db.booking.findUnique({ where: { ref }, select });
  if (!b) return { outcome: "refused", reason: `No booking ${ref}.` };

  if (changed.count === 1 && b.confirmedAt) {
    // After the change is saved: if Redis is down, the booking is still confirmed and
    // the sweep sends the emails later.
    await queueConfirmationEmails(ref);
    return { outcome: "confirmed", booking: { ...b, confirmedAt: b.confirmedAt } };
  }

  switch (b.status) {
    case "confirmed":
    case "completed":
      return { outcome: "already_confirmed", booking: { ...b, confirmedAt: b.confirmedAt ?? now } };
    case "pending_payment":
      // Its hold ran out but nobody marked it yet: keep the status honest.
      await db.booking.updateMany({ where: { ref, status: "pending_payment", holdUntil: { lte: now } }, data: { status: "expired" } });
      return { outcome: "refused", reason: `${ref} expired at ${indiaTime(b.holdUntil)} (India time), not confirmed. Its cab may be booked by someone else.` };
    case "expired":
      return { outcome: "refused", reason: `${ref} expired at ${indiaTime(b.holdUntil)} (India time), not confirmed. Its cab may be booked by someone else.` };
    case "cancelled":
      return { outcome: "refused", reason: `${ref} was cancelled${b.cancelledAt ? ` on ${indiaTime(b.cancelledAt)} (India time)` : ""}, not confirmed.` };
  }
}
