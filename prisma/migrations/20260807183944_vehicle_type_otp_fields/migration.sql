-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('ECONOMY', 'STANDARD', 'XL');

-- AlterTable Trip
ALTER TABLE "Trip" ADD COLUMN "passengerCount" INTEGER,
ADD COLUMN "pickupOtp" TEXT,
ADD COLUMN "pickupOtpExpiresAt" TIMESTAMP(3),
ADD COLUMN "vehicleType" "VehicleType";

UPDATE "Trip" SET "passengerCount" = 1 WHERE "passengerCount" IS NULL;
UPDATE "Trip" SET "vehicleType" = 'STANDARD' WHERE "vehicleType" IS NULL;

ALTER TABLE "Trip" ALTER COLUMN "passengerCount" SET NOT NULL;
ALTER TABLE "Trip" ALTER COLUMN "vehicleType" SET NOT NULL;

-- AlterTable Vehicle
ALTER TABLE "Vehicle" ADD COLUMN "type" "VehicleType";
UPDATE "Vehicle" SET "type" = 'STANDARD' WHERE "type" IS NULL;
ALTER TABLE "Vehicle" ALTER COLUMN "type" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Trip_vehicleType_idx" ON "Trip"("vehicleType");
