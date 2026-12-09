-- CreateEnum
CREATE TYPE "PageStatus" AS ENUM ('published', 'draft');

-- CreateEnum
CREATE TYPE "PageLayout" AS ENUM ('standard', 'taxi');

-- CreateEnum
CREATE TYPE "PageCategory" AS ENUM ('package_list', 'tourism', 'places_to_visit', 'things_to_do', 'route_guide', 'taxi', 'places', 'company', 'legal');

-- CreateTable
CREATE TABLE "pages" (
    "id" UUID NOT NULL,
    "path" VARCHAR(160) NOT NULL,
    "layout" "PageLayout" NOT NULL DEFAULT 'standard',
    "category" "PageCategory" NOT NULL,
    "status" "PageStatus" NOT NULL DEFAULT 'draft',
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "content" JSONB NOT NULL,
    "title" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pages_path_key" ON "pages"("path");

-- CreateIndex
CREATE INDEX "pages_status_category_sort_order_idx" ON "pages"("status", "category", "sort_order");

-- CreateIndex
CREATE INDEX "pages_created_at_idx" ON "pages"("created_at" DESC);
