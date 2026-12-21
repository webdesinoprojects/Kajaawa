-- Cab inventory by city (21 Dec 2026): stock per city (inside a state) and cab type, a normal
-- number plus changes on single dates, instead of per trip. Only adds: the live site's older
-- code keeps working; per-trip stock (cab_stock, cab_holds.pool) is removed after deploy.
-- AlterTable
ALTER TABLE "cab_holds" ADD COLUMN     "city_id" UUID;

-- CreateTable
CREATE TABLE "cab_stock_cities" (
    "id" UUID NOT NULL,
    "area_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "places" TEXT[],
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_stock_cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_city_stock" (
    "id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "count" INTEGER NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_city_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_city_stock_changes" (
    "id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "count" INTEGER NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_city_stock_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cab_stock_cities_name_key" ON "cab_stock_cities"("name");

-- CreateIndex
CREATE INDEX "cab_stock_cities_area_id_idx" ON "cab_stock_cities"("area_id");

-- CreateIndex
CREATE INDEX "cab_city_stock_vehicle_id_idx" ON "cab_city_stock"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_city_stock_city_id_vehicle_id_key" ON "cab_city_stock"("city_id", "vehicle_id");

-- CreateIndex
CREATE INDEX "cab_city_stock_changes_vehicle_id_idx" ON "cab_city_stock_changes"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_city_stock_changes_city_id_vehicle_id_date_key" ON "cab_city_stock_changes"("city_id", "vehicle_id", "date");

-- CreateIndex
CREATE INDEX "cab_holds_city_id_vehicle_id_date_idx" ON "cab_holds"("city_id", "vehicle_id", "date");

-- AddForeignKey
ALTER TABLE "cab_stock_cities" ADD CONSTRAINT "cab_stock_cities_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "cab_service_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_city_stock" ADD CONSTRAINT "cab_city_stock_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cab_stock_cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_city_stock" ADD CONSTRAINT "cab_city_stock_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_city_stock_changes" ADD CONSTRAINT "cab_city_stock_changes_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cab_stock_cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_city_stock_changes" ADD CONSTRAINT "cab_city_stock_changes_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_holds" ADD CONSTRAINT "cab_holds_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cab_stock_cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

