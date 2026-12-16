-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('published', 'hidden');

-- CreateEnum
CREATE TYPE "ReviewSubject" AS ENUM ('tour', 'experience', 'general');

-- AlterEnum
ALTER TYPE "AuditTargetType" ADD VALUE 'review';

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'published',
    "subject" "ReviewSubject" NOT NULL,
    "subject_slug" VARCHAR(120),
    "destinations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "name" VARCHAR(100) NOT NULL,
    "place" VARCHAR(100) NOT NULL DEFAULT '',
    "date" DATE NOT NULL,
    "rating" SMALLINT NOT NULL,
    "text" TEXT NOT NULL,
    "package_name" VARCHAR(120) NOT NULL DEFAULT '',
    "reply" TEXT NOT NULL DEFAULT '',
    "reply_date" DATE,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reviews_subject_subject_slug_status_idx" ON "reviews"("subject", "subject_slug", "status");

-- CreateIndex
CREATE INDEX "reviews_status_date_idx" ON "reviews"("status", "date" DESC);

