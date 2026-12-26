-- A customer can ask from My bookings to cancel (client request, 26 Dec 2026). It only asks: the
-- office gets an email and decides. Nothing about the booking itself changes.
ALTER TYPE "EmailType" ADD VALUE 'cancel_request_office';
ALTER TABLE "bookings" ADD COLUMN "cancel_requested_at" TIMESTAMPTZ(3), ADD COLUMN "cancel_request_reason" VARCHAR(500);
