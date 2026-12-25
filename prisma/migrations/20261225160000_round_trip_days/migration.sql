-- Round trips priced per day by trip length (client request, 25 Dec 2026). Adds only: a route with no
-- day groups keeps its same-day price and extra days.
ALTER TABLE "cab_routes" ADD COLUMN "round_days" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "cab_route_fares" ADD COLUMN "per_day" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
