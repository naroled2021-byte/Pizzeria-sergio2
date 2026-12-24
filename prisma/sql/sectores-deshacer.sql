-- DropForeignKey
ALTER TABLE "SectorAssignment" DROP CONSTRAINT "SectorAssignment_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "SectorAssignment" DROP CONSTRAINT "SectorAssignment_productId_fkey";

-- DropForeignKey
ALTER TABLE "SectorAssignment" DROP CONSTRAINT "SectorAssignment_sectorId_fkey";

-- DropForeignKey
ALTER TABLE "OrderProduction" DROP CONSTRAINT "OrderProduction_orderId_fkey";

-- DropForeignKey
ALTER TABLE "OrderSector" DROP CONSTRAINT "OrderSector_orderId_fkey";

-- DropForeignKey
ALTER TABLE "OrderSector" DROP CONSTRAINT "OrderSector_sectorId_fkey";

-- DropForeignKey
ALTER TABLE "ProductionScreen" DROP CONSTRAINT "ProductionScreen_sectorId_fkey";

-- DropForeignKey
ALTER TABLE "ProductionEvent" DROP CONSTRAINT "ProductionEvent_orderId_fkey";

-- DropForeignKey
ALTER TABLE "ProductionEvent" DROP CONSTRAINT "ProductionEvent_sectorId_fkey";

-- DropTable
DROP TABLE "ProductionSector";

-- DropTable
DROP TABLE "SectorAssignment";

-- DropTable
DROP TABLE "OrderProduction";

-- DropTable
DROP TABLE "OrderSector";

-- DropTable
DROP TABLE "ProductionScreen";

-- DropTable
DROP TABLE "ProductionEvent";

