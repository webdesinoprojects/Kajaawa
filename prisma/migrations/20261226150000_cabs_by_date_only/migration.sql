-- Cabs are filled by dates only (client request, 26 Dec 2026): no everyday number any more.
-- Every everyday number is written onto the next 365 days (and the last 30, for the table), so no
-- cab changes on the website. Dates that already have their own number keep it. Adds only: the
-- old table "cab_city_stock" stays, unused.
INSERT INTO "cab_city_stock_changes" ("id", "city_id", "vehicle_id", "date", "count", "updated_at")
SELECT gen_random_uuid(), s."city_id", s."vehicle_id", to_char(d, 'YYYY-MM-DD'), s."count", now()
FROM "cab_city_stock" s
CROSS JOIN generate_series(
  (now() AT TIME ZONE 'Asia/Kolkata')::date - 30,
  (now() AT TIME ZONE 'Asia/Kolkata')::date + 364,
  interval '1 day'
) d
ON CONFLICT ("city_id", "vehicle_id", "date") DO NOTHING;
