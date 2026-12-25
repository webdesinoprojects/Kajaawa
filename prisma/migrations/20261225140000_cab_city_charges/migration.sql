-- Extra charges per city and cab type (client request, 25 Dec 2026), instead of one set per cab type.
-- Adds only. The cab types' own columns stay, unused.
CREATE TABLE "cab_city_charges" (
    "id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "extra_km" INTEGER NOT NULL DEFAULT 0,
    "extra_hour" INTEGER NOT NULL DEFAULT 0,
    "waiting" INTEGER NOT NULL DEFAULT 0,
    "per_extra_day" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_city_charges_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cab_city_charges_city_id_vehicle_id_key" ON "cab_city_charges"("city_id", "vehicle_id");
CREATE INDEX "cab_city_charges_vehicle_id_idx" ON "cab_city_charges"("vehicle_id");
ALTER TABLE "cab_city_charges" ADD CONSTRAINT "cab_city_charges_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cab_stock_cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cab_city_charges" ADD CONSTRAINT "cab_city_charges_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Charges already typed on a cab type carry on in every city, so no price changes by itself.
INSERT INTO "cab_city_charges" ("id", "city_id", "vehicle_id", "extra_km", "extra_hour", "waiting", "per_extra_day", "updated_at")
SELECT gen_random_uuid(), c."id", v."id", v."extra_km", v."extra_hour", v."waiting", v."per_extra_day", now()
FROM "cab_stock_cities" c CROSS JOIN "cab_vehicles" v
WHERE v."extra_km" > 0 OR v."extra_hour" > 0 OR v."waiting" > 0 OR v."per_extra_day" > 0;
