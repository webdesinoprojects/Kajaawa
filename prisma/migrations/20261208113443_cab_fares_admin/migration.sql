-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditTargetType" ADD VALUE 'cab_fare';
ALTER TYPE "AuditTargetType" ADD VALUE 'taxi_package';

-- AlterTable
ALTER TABLE "cab_vehicles" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;
