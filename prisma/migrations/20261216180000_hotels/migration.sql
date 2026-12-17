-- CreateEnum
CREATE TYPE "HotelStatus" AS ENUM ('published', 'draft');

-- AlterEnum
ALTER TYPE "AuditTargetType" ADD VALUE 'hotel';

-- CreateTable
CREATE TABLE "hotels" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "status" "HotelStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "name" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hotels_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hotels_slug_key" ON "hotels"("slug");

-- CreateIndex
CREATE INDEX "hotels_status_name_idx" ON "hotels"("status", "name");

-- CreateIndex
CREATE INDEX "hotels_name_idx" ON "hotels"("name");

-- CreateIndex
CREATE INDEX "hotels_place_name_idx" ON "hotels"("place", "name");
