-- AlterTable
ALTER TABLE "cab_hourly_slabs" ADD COLUMN     "cab_order" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "cab_routes" ADD COLUMN     "cab_order" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "cab_transfers" ADD COLUMN     "cab_order" TEXT[] DEFAULT ARRAY[]::TEXT[];
