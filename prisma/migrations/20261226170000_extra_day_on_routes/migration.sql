-- "Extra day" is only on the route now, not in a city's extra charges (client request, 26 Dec 2026).
-- A route's round-trip price with no extra-day amount used its pickup city's: that amount is written
-- onto it (0 when the city had none), so no price changes. "cab_city_charges"."per_extra_day" stays, unused.
UPDATE "cab_route_fares" f
SET "per_extra_day" = coalesce((
  SELECT ch."per_extra_day"
  FROM "cab_city_charges" ch
  WHERE ch."vehicle_id" = f."vehicle_id"
    AND ch."city_id" = (
      SELECT c."id"
      FROM "cab_stock_cities" c
      LEFT JOIN "cab_places" p ON p."city_id" = c."id" AND lower(p."name") = lower(r."from_city")
      WHERE p."id" IS NOT NULL
         OR ' ' || btrim(regexp_replace(lower(r."from_city"), '[^[:alnum:]]+', ' ', 'g')) || ' '
            LIKE '% ' || btrim(regexp_replace(lower(c."name"), '[^[:alnum:]]+', ' ', 'g')) || ' %'
      ORDER BY (lower(c."name") = lower(r."from_city")) DESC, (p."id" IS NOT NULL) DESC, length(c."name") DESC
      LIMIT 1
    )
), 0)
FROM "cab_routes" r
WHERE r."id" = f."route_id" AND f."round_trip" IS NOT NULL AND f."per_extra_day" IS NULL;
