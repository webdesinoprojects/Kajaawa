-- CreateEnum
CREATE TYPE "TaxiPackageStatus" AS ENUM ('published', 'draft');

-- AlterTable
ALTER TABLE "cab_pages" ADD COLUMN     "booking_prefill" JSONB;

-- CreateTable
CREATE TABLE "cab_vehicles" (
    "id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "seats" SMALLINT NOT NULL,
    "ac" BOOLEAN NOT NULL,
    "extra_km" INTEGER NOT NULL,
    "extra_hour" INTEGER NOT NULL,
    "waiting" INTEGER NOT NULL,
    "per_extra_day" INTEGER NOT NULL,
    "shape" VARCHAR(10) NOT NULL,
    "image" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_routes" (
    "id" UUID NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "from_city" VARCHAR(100) NOT NULL,
    "to_city" VARCHAR(100) NOT NULL,
    "pair_key" VARCHAR(201) NOT NULL,
    "distance_km" INTEGER NOT NULL,
    "duration" TEXT NOT NULL,
    "page_slug" VARCHAR(120),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_route_fares" (
    "id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "one_way" INTEGER NOT NULL,
    "round_trip" INTEGER,
    "per_extra_day" INTEGER,

    CONSTRAINT "cab_route_fares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_transfers" (
    "id" UUID NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "airport" VARCHAR(100) NOT NULL,
    "area" VARCHAR(100) NOT NULL,
    "pair_key" VARCHAR(201) NOT NULL,
    "distance_km" INTEGER NOT NULL,
    "duration" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_transfer_fares" (
    "id" UUID NOT NULL,
    "transfer_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "pickup_fare" INTEGER,
    "drop_fare" INTEGER,

    CONSTRAINT "cab_transfer_fares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_hourly_slabs" (
    "id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "hours" SMALLINT NOT NULL,
    "km" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_hourly_slabs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_hourly_fares" (
    "id" UUID NOT NULL,
    "slab_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "fare" INTEGER NOT NULL,

    CONSTRAINT "cab_hourly_fares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxi_packages" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "status" "TaxiPackageStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "title" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "taxi_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxi_package_prices" (
    "id" UUID NOT NULL,
    "package_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "price" INTEGER NOT NULL,

    CONSTRAINT "taxi_package_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_service_areas" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "cities" TEXT[],
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cab_service_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cab_area_stock" (
    "id" UUID NOT NULL,
    "area_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "cab_area_stock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cab_vehicles_key_key" ON "cab_vehicles"("key");

-- CreateIndex
CREATE UNIQUE INDEX "cab_routes_key_key" ON "cab_routes"("key");

-- CreateIndex
CREATE UNIQUE INDEX "cab_routes_pair_key_key" ON "cab_routes"("pair_key");

-- CreateIndex
CREATE INDEX "cab_route_fares_vehicle_id_idx" ON "cab_route_fares"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_route_fares_route_id_vehicle_id_key" ON "cab_route_fares"("route_id", "vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_transfers_key_key" ON "cab_transfers"("key");

-- CreateIndex
CREATE UNIQUE INDEX "cab_transfers_pair_key_key" ON "cab_transfers"("pair_key");

-- CreateIndex
CREATE INDEX "cab_transfer_fares_vehicle_id_idx" ON "cab_transfer_fares"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_transfer_fares_transfer_id_vehicle_id_key" ON "cab_transfer_fares"("transfer_id", "vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_hourly_slabs_key_key" ON "cab_hourly_slabs"("key");

-- CreateIndex
CREATE INDEX "cab_hourly_fares_vehicle_id_idx" ON "cab_hourly_fares"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_hourly_fares_slab_id_vehicle_id_key" ON "cab_hourly_fares"("slab_id", "vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "taxi_packages_slug_key" ON "taxi_packages"("slug");

-- CreateIndex
CREATE INDEX "taxi_packages_status_sort_order_idx" ON "taxi_packages"("status", "sort_order");

-- CreateIndex
CREATE INDEX "taxi_package_prices_vehicle_id_idx" ON "taxi_package_prices"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "taxi_package_prices_package_id_vehicle_id_key" ON "taxi_package_prices"("package_id", "vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_service_areas_name_key" ON "cab_service_areas"("name");

-- CreateIndex
CREATE INDEX "cab_area_stock_vehicle_id_idx" ON "cab_area_stock"("vehicle_id");

-- CreateIndex
CREATE UNIQUE INDEX "cab_area_stock_area_id_vehicle_id_key" ON "cab_area_stock"("area_id", "vehicle_id");

-- AddForeignKey
ALTER TABLE "cab_route_fares" ADD CONSTRAINT "cab_route_fares_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "cab_routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_route_fares" ADD CONSTRAINT "cab_route_fares_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_transfer_fares" ADD CONSTRAINT "cab_transfer_fares_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "cab_transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_transfer_fares" ADD CONSTRAINT "cab_transfer_fares_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_hourly_fares" ADD CONSTRAINT "cab_hourly_fares_slab_id_fkey" FOREIGN KEY ("slab_id") REFERENCES "cab_hourly_slabs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_hourly_fares" ADD CONSTRAINT "cab_hourly_fares_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taxi_package_prices" ADD CONSTRAINT "taxi_package_prices_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "taxi_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taxi_package_prices" ADD CONSTRAINT "taxi_package_prices_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_area_stock" ADD CONSTRAINT "cab_area_stock_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "cab_service_areas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cab_area_stock" ADD CONSTRAINT "cab_area_stock_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "cab_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
