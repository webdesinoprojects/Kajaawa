-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "paid_payment_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "bookings_paid_payment_id_key" ON "bookings"("paid_payment_id");
