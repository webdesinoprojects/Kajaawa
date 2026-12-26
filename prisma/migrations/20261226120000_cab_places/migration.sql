-- Locations under each Cab inventory city (client request, 26 Dec 2026). Adds only.
CREATE TABLE "cab_places" (
    "id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "airport" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_places_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cab_places_name_key" ON "cab_places"("name");
CREATE INDEX "cab_places_city_id_idx" ON "cab_places"("city_id");
ALTER TABLE "cab_places" ADD CONSTRAINT "cab_places_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cab_stock_cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The places today's fares and packages already use: a location of the city whose name is in them
-- (whole words, the longest name wins, as the website matches them), else a city with no cabs.
-- An airport with no such city is left for staff to add under the right one.
DO $$
DECLARE
  used RECORD;
  in_city UUID;
  in_area UUID;
BEGIN
  FOR used IN
    SELECT min(regexp_replace(btrim(u.place), '\s+', ' ', 'g')) AS place,
           bool_or(u.airport OR u.place ~* '\mairport\M') AS airport
    FROM (
      SELECT "from_city" AS place, false AS airport FROM "cab_routes"
      UNION ALL SELECT "to_city", false FROM "cab_routes"
      UNION ALL SELECT "airport", true FROM "cab_transfers"
      UNION ALL SELECT "area", false FROM "cab_transfers"
      UNION ALL SELECT "content"->>'start', false FROM "taxi_packages"
    ) u
    WHERE btrim(coalesce(u.place, '')) <> ''
    GROUP BY lower(regexp_replace(btrim(u.place), '\s+', ' ', 'g'))
    ORDER BY length(min(u.place)), min(u.place)
  LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM "cab_stock_cities" c WHERE lower(c."name") = lower(used.place));

    SELECT c."id" INTO in_city
    FROM "cab_stock_cities" c
    WHERE ' ' || btrim(regexp_replace(lower(used.place), '[^[:alnum:]]+', ' ', 'g')) || ' '
          LIKE '% ' || btrim(regexp_replace(lower(c."name"), '[^[:alnum:]]+', ' ', 'g')) || ' %'
    ORDER BY length(c."name") DESC
    LIMIT 1;

    IF in_city IS NOT NULL THEN
      INSERT INTO "cab_places" ("id", "city_id", "name", "airport", "updated_at")
      VALUES (gen_random_uuid(), in_city, used.place, used.airport, now());
    ELSIF NOT used.airport THEN
      INSERT INTO "cab_service_areas" ("id", "name", "cities", "updated_at")
      VALUES (gen_random_uuid(), used.place, ARRAY[used.place], now())
      ON CONFLICT ("name") DO UPDATE SET "name" = EXCLUDED."name"
      RETURNING "id" INTO in_area;
      INSERT INTO "cab_stock_cities" ("id", "area_id", "name", "places", "updated_at")
      VALUES (gen_random_uuid(), in_area, used.place, ARRAY[]::TEXT[], now());
    END IF;
  END LOOP;
END $$;
