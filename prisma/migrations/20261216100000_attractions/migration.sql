-- CreateEnum
CREATE TYPE "AttractionStatus" AS ENUM ('published', 'draft');

-- AlterEnum
ALTER TYPE "AuditTargetType" ADD VALUE 'attraction';

-- CreateTable
CREATE TABLE "attractions" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "destination_slug" VARCHAR(120) NOT NULL,
    "status" "AttractionStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "name" TEXT NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attractions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attractions_slug_key" ON "attractions"("slug");

-- CreateIndex
CREATE INDEX "attractions_destination_slug_status_created_at_idx" ON "attractions"("destination_slug", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "attractions_status_created_at_idx" ON "attractions"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "attractions_created_at_idx" ON "attractions"("created_at" DESC);

