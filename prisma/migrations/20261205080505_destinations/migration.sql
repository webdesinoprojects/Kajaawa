-- CreateEnum
CREATE TYPE "DestinationStatus" AS ENUM ('published', 'draft');

-- CreateTable
CREATE TABLE "destinations" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "status" "DestinationStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "name" TEXT NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "destinations_slug_key" ON "destinations"("slug");

-- CreateIndex
CREATE INDEX "destinations_status_created_at_idx" ON "destinations"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "destinations_created_at_idx" ON "destinations"("created_at" DESC);
