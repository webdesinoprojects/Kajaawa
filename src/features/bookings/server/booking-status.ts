import "server-only";
import { clock } from "@/features/cab-booking/rules";
import { getDb } from "@/server/db/prisma";
import { isCashfreeOn } from "@/server/payments/cashfree";
import { ApiError } from "@/server/utils/api-error";
import { createRateLimiter } from "@/server/utils/rate-limit";
import { itemName, type CabBookingDetails } from "../bookings.schema";
import { checkWithCashfree } from "./reconcile";

/**
 * What the return page `/booking/<ref>/` shows (`GET /api/bookings/<ref>/status/`,
 * BOOKING_AND_PAYMENT.md 7d, phase 4).
 *
 * Decided 8 Dec 2026: anyone with the link sees the status and the trip only. No name,
 * phone, email or address: a ref is short enough to guess, and the full details are in
 * the confirmation email, which only the customer gets.
 *
 * `check`: while the booking waits for payment, the server may ask Cashfree once (the
 * webhook can be a little behind the customer coming back). At most once per booking
 * every 10 seconds, whoever asks.
 */

const REF = /^KJ-\d{4}-[2-9A-Z]{4}$/;
const CHECK_EVERY_MS = 10_000;

/** Per connection: the page polls every few seconds while it waits. */
const statusRequests = createRateLimiter("booking-status", { windowMs: 60_000, max: 60 });

const lastCheck = globalThis as typeof globalThis & { __kajaawaStatusChecks?: Map<string, number> };

export type PublicBookingStatus = {
  ref: string;
  /** "waiting_payment" while the cab is held and the order can be paid. */
  status: "waiting_payment" | "confirmed" | "completed" | "expired" | "cancelled";
  /** A successful payment exists. With `expired` it means: paid, but the cab was gone (we'll call). */
  paymentReceived: boolean;
  /** ISO; until when it can be paid (only while waiting). */
  payBy: string | null;
  trip: {
    label: string;
    /** Taxi packages only. */
    packageTitle: string | null;
    /** Experiences only. */
    experienceTitle: string | null;
    tourTitle: string | null;
    people: number | null;
    from: string;
    to: string;
    pickupDate: string;
    pickupTime: string;
    returnDate: string | null;
    returnTime: string | null;
    vehicle: string;
  };
  total: number;
  payNow: number;
  balance: number;
};

export async function getBookingStatus(rawRef: string, { check, clientKey }: { check: boolean; clientKey: string }): Promise<PublicBookingStatus> {
  const ref = rawRef.trim().toUpperCase();
  if (!REF.test(ref)) throw ApiError.notFound("No booking with this reference.");

  const limit = statusRequests.take(clientKey);
  if (!limit.allowed) throw ApiError.rateLimited(limit.retryAfterSec, "Too many requests. Please wait a moment.");

  const db = getDb();
  const read = () =>
    db.booking.findUnique({
      where: { ref },
      select: {
        ref: true,
        status: true,
        holdUntil: true,
        cfOrderId: true,
        details: true,
        pickupDate: true,
        pickupTime: true,
        fromPlace: true,
        toPlace: true,
        total: true,
        payNow: true,
        balance: true,
        payments: { where: { status: "success" }, select: { id: true }, take: 1 },
      },
    });

  let b = await read();
  if (!b) throw ApiError.notFound("No booking with this reference.");

  const unpaid = !b.payments.length && b.cfOrderId && (b.status === "pending_payment" || b.status === "expired");
  if (check && unpaid && isCashfreeOn()) {
    lastCheck.__kajaawaStatusChecks ??= new Map();
    const checks = lastCheck.__kajaawaStatusChecks;
    const now = clock();
    if (now - (checks.get(ref) ?? 0) >= CHECK_EVERY_MS) {
      checks.set(ref, now);
      if (checks.size > 5_000) checks.clear(); // only a throttle: forgetting is harmless
      try {
        await checkWithCashfree(ref);
        b = (await read()) ?? b;
      } catch (error) {
        // The page just shows what we know; the webhook or the sweep will catch up.
        console.warn(`[payments] Status check for ${ref} could not ask Cashfree:`, error instanceof Error ? error.message : error);
      }
    }
  }

  const d = b.details as CabBookingDetails;
  const waiting = b.status === "pending_payment" && b.holdUntil.getTime() > clock();
  return {
    ref: b.ref,
    status: waiting ? "waiting_payment" : b.status === "pending_payment" ? "expired" : b.status,
    paymentReceived: b.payments.length > 0,
    payBy: waiting ? b.holdUntil.toISOString() : null,
    trip: {
      label: d.label,
      packageTitle: d.package?.title ?? null,
      from: b.fromPlace,
      to: b.toPlace,
      pickupDate: b.pickupDate,
      pickupTime: b.pickupTime,
      returnDate: d.return?.date ?? null,
      returnTime: d.return?.time ?? null,
      vehicle: itemName(d),
      experienceTitle: d.experience?.title ?? null,
      tourTitle: d.tour?.title ?? null,
      people: d.experience?.people ?? d.tour?.people ?? null,
    },
    total: b.total,
    payNow: b.payNow,
    balance: b.balance,
  };
}
