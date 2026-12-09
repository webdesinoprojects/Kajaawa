-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "cf_order_id" VARCHAR(40),
ADD COLUMN     "payment_session_id" TEXT,
ADD COLUMN     "status_note" TEXT;
