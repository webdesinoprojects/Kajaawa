-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('upload', 'old_site');

-- AlterEnum
ALTER TYPE "AuditTargetType" ADD VALUE 'media';

-- CreateTable
CREATE TABLE "media" (
    "id" UUID NOT NULL,
    "kind" "MediaKind" NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "public_id" VARCHAR(255),
    "file_name" VARCHAR(200) NOT NULL,
    "alt" VARCHAR(300) NOT NULL DEFAULT '',
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER,
    "uploaded_by_id" UUID,
    "uploaded_by_name" VARCHAR(80),
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_url_key" ON "media"("url");

-- CreateIndex
CREATE UNIQUE INDEX "media_public_id_key" ON "media"("public_id");

-- CreateIndex
CREATE INDEX "media_created_at_idx" ON "media"("created_at" DESC);

-- CreateIndex
CREATE INDEX "media_kind_created_at_idx" ON "media"("kind", "created_at" DESC);
