-- Until 24 Dec 2026 a payment had to be the exact order amount. Cashfree adds its fee to what the
-- customer pays (INR 1.01 for an order of INR 1), so good payments were flagged "Amount doesn't
-- match". New ones are no longer flagged; this closes the old flags, so those bookings stop showing
-- under "Needs attention". Only where the full amount was paid, with at most 5% on top. Nothing
-- else about the payment or its booking changes.
UPDATE "payments" p
SET "handled_at" = now(),
    "handled_by_name" = 'System',
    "handled_note" = 'Only the Cashfree fee was added to the amount. Closed automatically (26 Dec 2026).'
FROM "bookings" b
WHERE b."id" = p."booking_id"
  AND p."problem_kind" = 'amount_mismatch'
  AND p."handled_at" IS NULL
  AND p."status" = 'success'
  AND p."currency" = 'INR'
  AND p."amount" >= b."pay_now"
  AND p."amount" <= b."pay_now" * 1.05
  AND p."created_at" < '2026-12-26T00:00:00+05:30';
