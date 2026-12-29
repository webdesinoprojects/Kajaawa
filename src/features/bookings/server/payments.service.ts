import "server-only";
import { heldStillFree, stockLock } from "@/features/tours/server/tour-stock.service";
import { cityStockOn } from "@/features/cab-booking/server/cab-stock.service";
import { clock } from "@/features/cab-booking/rules";
import type { PaymentProblem, PaymentStatus, Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import type { CashfreePaymentStatus } from "@/server/payments/cashfree";
import { jobId } from "@/server/queue/jobs";
import { addJob } from "@/server/queue/queues";
import { queueConfirmationEmails } from "./booking-emails";
import { holdingAt } from "./holds";
import { confirmBooking } from "./confirm-booking";
import { PROBLEM_EMAILS } from "./problem-emails";

/**
 * What happens when Cashfree reports a payment (BOOKING_AND_PAYMENT.md 7d, phase 3).
 * Called by the verified webhook and, in phase 4, by the sweep asking Cashfree. Never
 * by the browser.
 *
 * Every step is safe to repeat (Cashfree sends a webhook more than once, and the sweep
 * may ask about the same payment): a payment is saved once (unique Cashfree id), a
 * booking is confirmed once, a problem is flagged once, and each email is sent once.
 *
 * Decided 8 Dec 2026:
 * - Paid after the hold ended: confirmed if the cab is still free; otherwise flagged, the
 *   office is alerted and the customer told we'll call (refunds by hand until step 6).
 * - Paid twice: the first payment confirms; the next is flagged, the office is asked to
 *   refund it and the customer told it will be refunded.
 */

/** A payment as Cashfree reports it (webhook or "get the order's payments"). */
export type IncomingPayment = {
  /** Cashfree's order_id = our booking ref. */
  orderId: string;
  cfPaymentId: string;
  status: CashfreePaymentStatus;
  /** What the customer paid. More than the order when Cashfree adds its fee for the customer. */
  amount: number;
  /** What the order asked for, as Cashfree reports it (absent on old events). */
  orderAmount?: number | null;
  currency: string;
  method?: string | null;
  bankReference?: string | null;
  message?: string | null;
  /** When it was paid (ISO), if Cashfree says. */
  time?: string | null;
  /** What Cashfree sent, kept for support questions. */
  raw: unknown;
};

const STATUS: Record<CashfreePaymentStatus, PaymentStatus> = {
  SUCCESS: "success",
  FAILED: "failed",
  USER_DROPPED: "user_dropped",
  PENDING: "pending",
  NOT_ATTEMPTED: "pending",
  CANCELLED: "cancelled",
  VOID: "cancelled",
};

/** Saves the payment and acts on it. Returns what happened, for the webhook log. */
export async function recordPayment(p: IncomingPayment): Promise<string> {
  const db = getDb();
  const booking = await db.booking.findUnique({ where: { ref: p.orderId }, select: { id: true, ref: true } });
  if (!booking) return `unknown order ${p.orderId}`;

  const status = STATUS[p.status] ?? "pending";
  const paidAt = p.time && !Number.isNaN(Date.parse(p.time)) ? new Date(p.time) : new Date(clock());

  const save = async () => {
    const prev = await db.payment.findUnique({ where: { cfPaymentId: p.cfPaymentId }, select: { bookingId: true, status: true, providerStatus: true, paidAt: true } });
    if (prev && prev.bookingId !== booking.id) throw new Error(`Payment ${p.cfPaymentId} is already saved for another booking.`);
    // A success is final: a late or repeated FAILED / PENDING report never undoes it.
    const keepSuccess = prev?.status === "success" && status !== "success";
    const data = {
      status: keepSuccess ? ("success" as const) : status,
      providerStatus: keepSuccess ? prev.providerStatus : p.status,
      amount: p.amount,
      currency: p.currency.toUpperCase().slice(0, 3),
      method: p.method?.slice(0, 40) ?? null,
      bankReference: p.bankReference ?? null,
      message: p.message ?? null,
      paidAt: keepSuccess ? prev.paidAt : status === "success" ? (prev?.paidAt ?? paidAt) : null,
      raw: (p.raw ?? {}) as Prisma.InputJsonValue,
    };
    return db.payment.upsert({ where: { cfPaymentId: p.cfPaymentId }, create: { bookingId: booking.id, cfPaymentId: p.cfPaymentId, ...data }, update: data });
  };

  let payment;
  try {
    payment = await save();
  } catch (error) {
    // The same payment saved at the same moment by a parallel webhook: save again as an update.
    if (!isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw error;
    payment = await save();
  }

  if (payment.status !== "success") return `${booking.ref}: payment ${p.cfPaymentId} ${p.status}, recorded`;
  return `${booking.ref}: ${await handlePaid(booking.ref, payment.id, p.orderAmount ?? null)}`;
}

/** A successful payment: confirm its booking, or flag why it can't. */
async function handlePaid(ref: string, paymentId: string, orderAmount: number | null, retried = false): Promise<string> {
  const db = getDb();
  const pay = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  const b = await db.booking.findUniqueOrThrow({ where: { ref }, select: { id: true, status: true, payNow: true, paidPaymentId: true, holdUntil: true } });

  if (pay.problemKind) {
    await queueProblemEmails(pay.problemKind, ref); // no-op when already queued or sent
    return `already flagged (${pay.problemKind})`;
  }

  // The order must be ours to the rupee, and at least that much paid. More is normal: when the
  // Cashfree account passes its fee on, the customer pays order + fee (₹1.01 for ₹1). Asking for
  // the exact amount left every such live payment unconfirmed (found 24 Dec 2026).
  const wrongOrder = orderAmount !== null && orderAmount !== b.payNow;
  if (pay.currency !== "INR" || wrongOrder || !(Number(pay.amount) >= b.payNow)) {
    return flag(pay.id, ref, "amount_mismatch", `Paid ${pay.currency} ${pay.amount.toFixed(2)}, the booking was INR ${b.payNow}${wrongOrder ? ` (Cashfree's order says ${orderAmount})` : ""}. Not confirmed: check it in Cashfree.`);
  }

  if (b.paidPaymentId === pay.id) return "already confirmed by this payment";

  switch (b.status) {
    case "confirmed":
    case "completed": {
      // Confirmed by the test command (no payment linked yet): this payment is the one.
      const adopted = await db.booking.updateMany({ where: { id: b.id, paidPaymentId: null }, data: { paidPaymentId: pay.id } });
      if (adopted.count) return "already confirmed; payment linked";
      return flag(pay.id, ref, "extra_payment", `A second payment for a booking that was already paid. Refund ₹${Number(pay.amount)} in the Cashfree dashboard.`);
    }
    case "cancelled":
      return flag(pay.id, ref, "cancelled_booking", `Paid ₹${Number(pay.amount)} for a booking that was cancelled. Call the customer and refund in the Cashfree dashboard.`);
    case "pending_payment":
    case "expired": {
      const result = await confirmBooking(ref, { paymentId: pay.id });
      if (result.outcome === "confirmed") return "confirmed";
      // Another payment confirmed it a moment ago: decide again (this one is then extra).
      if (result.outcome === "already_confirmed" && !retried) return handlePaid(ref, paymentId, orderAmount, true);
      // The hold had ended (decision D8).
      const late = await confirmLatePayment(b.id, pay.id);
      if (late === "confirmed") {
        await queueConfirmationEmails(ref);
        return "paid after the hold ended; cab still free, confirmed";
      }
      if (late === "changed" && !retried) return handlePaid(ref, paymentId, orderAmount, true);
      return flag(pay.id, ref, "late_cab_gone", `Paid ₹${Number(pay.amount)} after the hold ended, and it was booked by someone else meanwhile. Offer another cab or date, or refund in the Cashfree dashboard.`);
    }
  }
}

/**
 * Paid after the hold ended: confirms if the cab is still free on every day of the trip.
 * The same locks as a new booking (bookings.service.ts), so it can't take the last cab
 * from someone booking it at this moment.
 */
async function confirmLatePayment(bookingId: string, paymentId: string): Promise<"confirmed" | "cab_gone" | "changed"> {
  return getDb().$transaction(async (tx) => {
    const holds = await tx.cabHold.findMany({ where: { bookingId }, select: { vehicleId: true, areaId: true, date: true, cityId: true } });
    // The same lock names as a new booking: the pickup city's stock, else the old area.
    const locks = holds.map((h) => (h.cityId ? `cab-hold:city:${h.cityId}:${h.vehicleId}:${h.date}` : `cab-hold:${h.areaId}:${h.vehicleId}:${h.date}`));
    const tourHolds = await tx.tourHold.findMany({ where: { bookingId }, select: { tourId: true, itemId: true, date: true, qty: true } });
    locks.push(...tourHolds.map((h) => stockLock(h.tourId, h.itemId, h.date)));
    locks.sort();
    for (const key of locks) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;

    const now = new Date(clock());
    const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { status: true } });
    if (b.status !== "pending_payment" && b.status !== "expired") return "changed";

    for (const h of holds) {
      // A hold made before stock by city (no city yet) is checked against its old area.
      const stock = h.cityId
        ? await cityStockOn(tx, h.cityId, h.vehicleId, h.date)
        : ((await tx.cabAreaStock.findUnique({ where: { areaId_vehicleId: { areaId: h.areaId, vehicleId: h.vehicleId } }, select: { count: true } }))?.count ?? 0);
      const same = h.cityId ? { cityId: h.cityId } : { areaId: h.areaId };
      const taken = await tx.cabHold.count({ where: { vehicleId: h.vehicleId, ...same, date: h.date, bookingId: { not: bookingId }, booking: holdingAt(now) } });
      if (taken >= stock) return "cab_gone";
    }
    if (!(await heldStillFree(tx, bookingId, tourHolds, now))) return "cab_gone";

    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "confirmed", confirmedAt: now, paidPaymentId: paymentId, statusNote: "Paid after the hold ended; it was still free, so it was confirmed." },
    });
    return "confirmed";
  });
}

/** Marks a payment's problem (once) and queues its emails. */
async function flag(paymentId: string, ref: string, kind: PaymentProblem, problem: string): Promise<string> {
  await getDb().payment.updateMany({ where: { id: paymentId, problemKind: null }, data: { problemKind: kind, problem } });
  await queueProblemEmails(kind, ref);
  return `flagged ${kind}`;
}

/** Never throws: without Redis, the sweep queues them later. */
export async function queueProblemEmails(kind: PaymentProblem, ref: string): Promise<void> {
  await Promise.all(PROBLEM_EMAILS[kind].map((type) => addJob("emails", "send", { type, ref }, { jobId: jobId(type, ref) })));
}
