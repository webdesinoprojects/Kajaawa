-- CreateEnum
CREATE TYPE "PaymentProblem" AS ENUM ('late_cab_gone', 'extra_payment', 'amount_mismatch', 'cancelled_booking');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EmailType" ADD VALUE 'payment_late_office';
ALTER TYPE "EmailType" ADD VALUE 'payment_late_customer';
ALTER TYPE "EmailType" ADD VALUE 'payment_extra_office';
ALTER TYPE "EmailType" ADD VALUE 'payment_extra_customer';
ALTER TYPE "EmailType" ADD VALUE 'payment_check_office';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "problem_kind" "PaymentProblem";
