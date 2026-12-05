-- CreateEnum
CREATE TYPE "TourStatus" AS ENUM ('published', 'draft');

-- AlterEnum
ALTER TYPE "AuditTargetType" ADD VALUE 'tour';

-- CreateTable
CREATE TABLE "tours" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "status" "TourStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "title" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tours_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tours_slug_key" ON "tours"("slug");

-- CreateIndex
CREATE INDEX "tours_status_sort_order_idx" ON "tours"("status", "sort_order");

-- CreateIndex
CREATE INDEX "tours_status_created_at_idx" ON "tours"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "tours_created_at_idx" ON "tours"("created_at" DESC);
