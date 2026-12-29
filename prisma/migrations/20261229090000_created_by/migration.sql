-- Who added each item, for the "Edit own" staff access (client request, 29 Dec 2026).
-- Existing items stay empty: "Edit own" staff can only view them.
ALTER TABLE "destinations" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "attractions" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "hotels" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "tours" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "cab_pages" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "cab_vehicles" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "cab_routes" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "cab_transfers" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "cab_hourly_slabs" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "taxi_packages" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "pages" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "reviews" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "redirects" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "blog_posts" ADD COLUMN "created_by_id" UUID;
