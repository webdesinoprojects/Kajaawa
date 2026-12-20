-- Cab inventory (20 Dec 2026): stock per trip (route one way / round trip, airport direction,
-- taxi package, hourly city) instead of per area. Only adds: the live site's older code
-- keeps working, and the area stock stays until the new code is deployed.

-- AlterTable
ALTER TABLE "cab_holds" ADD COLUMN     "pool" VARCHAR(200);

-- CreateTable
CREATE TABLE "cab_stock" (
    "id" UUID NOT NULL,
    "pool" VARCHAR(200) NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "count" INTEGER NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_stock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cab_stock_vehicle_id_idx" ON "cab_stock"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_stock_pool_vehicle_id_key" ON "cab_stock"("pool", "vehicle_id");

-- CreateIndex
CREATE INDEX "cab_holds_pool_vehicle_id_date_idx" ON "cab_holds"("pool", "vehicle_id", "date");

-- AddForeignKey
ALTER TABLE "cab_stock" ADD CONSTRAINT "cab_stock_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
