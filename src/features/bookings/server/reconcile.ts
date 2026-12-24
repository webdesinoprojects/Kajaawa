import "server-only";
import { clock } from "@/features/cab-booking/rules";
import { getDb } from "@/server/db/prisma";
import { CashfreeError, getOrderPayments } from "@/server/payments/cashfree";
import { recordPayment } from "./payments.service";

/**
 * Asking Cashfree directly (BOOKING_AND_PAYMENT.md 7d, phase 4), for when a webhook is late
 * or never comes. Still the server asking Cashfree with our keys, never the browser telling
 * us: what Cashfree answers goes through the same `recordPayment()` as a webhook.
 */

/** Payment states worth saving (NOT_ATTEMPTED is an empty attempt). */
const WORTH_SAVING = new Set(["SUCCESS", "FAILED", "USER_DROPPED", "PENDING", "CANCELLED", "VOID"]);

/** Asks Cashfree about one booking's order and acts on what it says. */
export async function checkWithCashfree(ref: string): Promise<string> {
  const payments = await getOrderPayments(ref);
  const results: string[] = [];
  for (const p of payments) {
    if (!WORTH_SAVING.has(p.payment_status)) continue;
    results.push(
      await recordPayment({
        orderId: ref,
        cfPaymentId: String(p.cf_payment_id),
        status: p.payment_status,
        amount: Number(p.payment_amount),
        orderAmount: p.order_amount !== undefined ? Number(p.order_amount) : null,
        currency: p.payment_currency,
        method: p.payment_group ?? null,
        bankReference: p.bank_reference ?? null,
        message: p.payment_message ?? null,
        time: p.payment_completion_time ?? p.payment_time ?? null,
        raw: p,
      }),
    );
  }
  return results.length ? results.join("; ") : `${ref}: no payments yet`;
}

/**
 * How long after its hold ends an unpaid booking is still asked about. The order closes
 * with the hold, but a UPI payment started just before can finish a little later.
 */
const LATE_WINDOW_MS = 60 * 60_000;
/** At most this many orders per sweep (Cashfree limits how fast we may ask). */
const BATCH = 25;

/**
 * Part of the sweep (every 5 minutes): bookings with a Cashfree order and no successful
 * payment, either still on hold or whose hold ended in the last hour.
 */
export async function reconcileUnpaid(): Promise<string> {
  const now = clock();
  const bookings = await getDb().booking.findMany({
    where: {
      cfOrderId: { not: null },
      payments: { none: { status: "success" } },
      OR: [{ status: "pending_payment" }, { status: "expired", holdUntil: { gt: new Date(now - LATE_WINDOW_MS) } }],
    },
    select: { ref: true },
    orderBy: { holdUntil: "asc" },
    take: BATCH,
  });

  let paid = 0;
  let failed = 0;
  for (const { ref } of bookings) {
    try {
      const result = await checkWithCashfree(ref);
      if (/confirmed|flagged/.test(result)) paid++;
    } catch (error) {
      failed++;
      const reason = error instanceof CashfreeError ? `${error.status} ${error.code}` : error instanceof Error ? error.message : String(error);
      console.warn(`[payments] Could not ask Cashfree about ${ref}: ${reason}`);
    }
  }
  return `asked Cashfree about ${bookings.length}, paid ${paid}${failed ? `, ${failed} could not be checked` : ""}`;
}
