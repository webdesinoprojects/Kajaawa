-- Tour inventory by package (client request, 30 Dec 2026): how many adults and children can start
-- on each date, and the places each booking takes. Replaces tour_stock_days and tour_holds, which
-- stay for the older code until it is gone (TODO.md). Adds only.
CREATE TABLE "tour_package_days" (
    "id" UUID NOT NULL,
    "tour_id" UUID NOT NULL,
    "package_id" VARCHAR(120) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "adults" INTEGER NOT NULL,
    "children" INTEGER NOT NULL,
    "offline_adults" INTEGER NOT NULL DEFAULT 0,
    "offline_children" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tour_package_days_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "tour_places" (
    "booking_id" UUID NOT NULL,
    "tour_id" UUID NOT NULL,
    "package_id" VARCHAR(120) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "adults" INTEGER NOT NULL,
    "children" INTEGER NOT NULL,

    CONSTRAINT "tour_places_pkey" PRIMARY KEY ("booking_id")
);
CREATE UNIQUE INDEX "tour_package_days_tour_id_package_id_date_key" ON "tour_package_days"("tour_id", "package_id", "date");
CREATE INDEX "tour_places_tour_id_package_id_date_idx" ON "tour_places"("tour_id", "package_id", "date");
ALTER TABLE "tour_package_days" ADD CONSTRAINT "tour_package_days_tour_id_fkey" FOREIGN KEY ("tour_id") REFERENCES "tours"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tour_places" ADD CONSTRAINT "tour_places_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tour_places" ADD CONSTRAINT "tour_places_tour_id_fkey" FOREIGN KEY ("tour_id") REFERENCES "tours"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tour bookings made before today count too, once their package's dates are filled in.
INSERT INTO "tour_places" ("booking_id", "tour_id", "package_id", "date", "adults", "children")
SELECT b."id", t."id", b."details"->'experience'->>'packageId', b."pickup_date",
       (b."details"->'travellers'->>'adults')::int, COALESCE((b."details"->'travellers'->>'children')::int, 0)
FROM "bookings" b
JOIN "tours" t ON t."slug" = b."details"->'experience'->>'slug'
WHERE b."details"->'experience'->>'packageId' IS NOT NULL
  AND length(b."details"->'experience'->>'packageId') <= 120
  AND b."details"->'travellers'->>'adults' IS NOT NULL;
