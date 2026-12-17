-- AlterTable
ALTER TABLE "cab_routes" ADD COLUMN     "destinations" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "cab_transfers" ADD COLUMN     "destinations" TEXT[] DEFAULT ARRAY[]::TEXT[];
