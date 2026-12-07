-- AlterTable
ALTER TABLE "app_users" ADD COLUMN "totpKodyZapasowe" TEXT;
ALTER TABLE "app_users" ADD COLUMN "totpOstatniKrok" INTEGER;
ALTER TABLE "app_users" ADD COLUMN "totpSekret" TEXT;
ALTER TABLE "app_users" ADD COLUMN "totpWlaczonoAt" DATETIME;

