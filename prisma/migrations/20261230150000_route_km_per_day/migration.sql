-- Km included per day on a route's round trips of 2 days or more (client request, 30 Dec 2026).
-- Empty = there and back once, as before. Adds only.
ALTER TABLE "cab_routes" ADD COLUMN "km_per_day" INTEGER;
