-- CreateEnum
CREATE TYPE "CabPageStatus" AS ENUM ('published', 'draft');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditTargetType" ADD VALUE 'cab_page';
ALTER TYPE "AuditTargetType" ADD VALUE 'redirect';
ALTER TYPE "AuditTargetType" ADD VALUE 'content_setting';

-- CreateTable
CREATE TABLE "cab_pages" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "status" "CabPageStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "title" TEXT NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redirects" (
    "id" UUID NOT NULL,
    "from_path" VARCHAR(500) NOT NULL,
    "to_path" VARCHAR(2000) NOT NULL,
    "status_code" SMALLINT NOT NULL DEFAULT 301,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "redirects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_settings" (
    "id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "content" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "content_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cab_pages_slug_key" ON "cab_pages"("slug");

-- CreateIndex
CREATE INDEX "cab_pages_status_created_at_idx" ON "cab_pages"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "cab_pages_created_at_idx" ON "cab_pages"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "redirects_from_path_key" ON "redirects"("from_path");

-- CreateIndex
CREATE UNIQUE INDEX "content_settings_key_key" ON "content_settings"("key");
