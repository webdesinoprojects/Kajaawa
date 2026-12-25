-- Hourly packages belong to one city (client request, 25 Dec 2026), with their own destination
-- ticks like routes and transfers. Adds only: an existing package gets no city, and stays off the
-- website until one is picked in Cab fares → Hourly.
ALTER TABLE "cab_hourly_slabs" ADD COLUMN "city" VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE "cab_hourly_slabs" ADD COLUMN "destinations" TEXT[] DEFAULT ARRAY[]::TEXT[];
