/**
 * Confirms a booking as if it had been paid, for testing before Cashfree is connected
 * (BOOKING_AND_PAYMENT.md 7c, phase 2). Runs the same `confirmBooking()` that the
 * payment webhook will call in step 4.
 *
 *   npm run booking:confirm -- KJ-2612-4F7Q
 *
 * Running it again on a confirmed booking changes nothing. A booking whose 15-minute hold
 * ran out, or that was cancelled, is refused. Exits 0 when the booking is confirmed
 * (now or before), 1 otherwise. Reads DATABASE_URL from .env.local (or .env), like the app.
 */
import { existsSync } from "node:fs";

const REF = /^KJ-\d{4}-[2-9A-Z]{4}$/;

async function main(): Promise<number> {
  const ref = process.argv[2]?.trim().toUpperCase();
  if (!ref || !REF.test(ref)) {
    console.error("Usage: npm run booking:confirm -- KJ-2612-4F7Q");
    return 1;
  }

  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
  const { confirmBooking } = await import("@/features/bookings/server/confirm-booking");
  const { formatInr } = await import("@/features/experiences/format");

  const result = await confirmBooking(ref);
  if (result.outcome === "refused") {
    console.error(result.reason);
    return 1;
  }
  const b = result.booking;
  const money = b.balance > 0 ? `${formatInr(b.payNow)} paid, ${formatInr(b.balance)} to the driver` : `${formatInr(b.payNow)} paid in full`;
  const trip = `${b.name}, ${b.fromPlace} → ${b.toPlace}, ${b.pickupDate} ${b.pickupTime}`;
  console.log(result.outcome === "confirmed" ? `${b.ref} confirmed (${money}). ${trip}.` : `${b.ref} was already confirmed; nothing changed. ${trip}.`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error("Could not confirm:", error);
    process.exit(1);
  },
);
