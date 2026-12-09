-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "handled_at" TIMESTAMPTZ(3),
ADD COLUMN     "handled_by_id" UUID,
ADD COLUMN     "handled_by_name" VARCHAR(80),
ADD COLUMN     "handled_note" TEXT;
