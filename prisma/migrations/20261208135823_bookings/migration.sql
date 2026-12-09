-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('pending_payment', 'confirmed', 'completed', 'expired', 'cancelled');

-- CreateEnum
CREATE TYPE "BookingKind" AS ENUM ('cab', 'taxi_package', 'experience', 'tour');

-- CreateEnum
CREATE TYPE "BookingPayMode" AS ENUM ('part', 'full');

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "ref" VARCHAR(20) NOT NULL,
    "submission_id" UUID NOT NULL,
    "kind" "BookingKind" NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'pending_payment',
    "details" JSONB NOT NULL,
    "pickup_date" VARCHAR(10) NOT NULL,
    "pickup_time" VARCHAR(5) NOT NULL,
    "from_place" TEXT NOT NULL,
    "to_place" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "pay_now" INTEGER NOT NULL,
    "balance" INTEGER NOT NULL,
    "pay_mode" "BookingPayMode" NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" VARCHAR(10) NOT NULL,
    "pickup_address" TEXT NOT NULL,
    "drop_address" TEXT,
    "flight" VARCHAR(12),
    "notes" TEXT,
    "hold_until" TIMESTAMPTZ(3) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "admin_note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_holds" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "area_id" UUID NOT NULL,
    "date" VARCHAR(10) NOT NULL,

    CONSTRAINT "cab_holds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bookings_ref_key" ON "bookings"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_submission_id_key" ON "bookings"("submission_id");

-- CreateIndex
CREATE INDEX "bookings_status_hold_until_idx" ON "bookings"("status", "hold_until");

-- CreateIndex
CREATE INDEX "bookings_phone_status_idx" ON "bookings"("phone", "status");

-- CreateIndex
CREATE INDEX "bookings_pickup_date_idx" ON "bookings"("pickup_date");

-- CreateIndex
CREATE INDEX "bookings_created_at_idx" ON "bookings"("created_at" DESC);

-- CreateIndex
CREATE INDEX "cab_holds_vehicle_id_area_id_date_idx" ON "cab_holds"("vehicle_id", "area_id", "date");

-- CreateIndex
CREATE INDEX "cab_holds_area_id_idx" ON "cab_holds"("area_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_holds_booking_id_date_key" ON "cab_holds"("booking_id", "date");

-- AddForeignKey
ALTER TABLE "cab_holds" ADD CONSTRAINT "cab_holds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_holds" ADD CONSTRAINT "cab_holds_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_holds" ADD CONSTRAINT "cab_holds_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "cab_service_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
