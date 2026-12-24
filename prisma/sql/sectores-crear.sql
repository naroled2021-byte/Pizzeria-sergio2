-- CreateTable
CREATE TABLE "ProductionSector" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "targetMinutes" INTEGER NOT NULL DEFAULT 20,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionSector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SectorAssignment" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT,
    "productId" TEXT,
    "sectorId" TEXT,

    CONSTRAINT "SectorAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderProduction" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "items" JSONB NOT NULL DEFAULT '[]',
    "completedAt" TIMESTAMP(3),
    "assembledById" TEXT,
    "assembledByName" TEXT,
    "assemblyStartedAt" TIMESTAMP(3),
    "assembledAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "deliveredTo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderProduction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderSector" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sectorId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "items" JSONB NOT NULL DEFAULT '[]',
    "changes" JSONB NOT NULL DEFAULT '[]',
    "rev" INTEGER NOT NULL DEFAULT 1,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "finishedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderSector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionScreen" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sectorId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "tokenHash" TEXT,
    "pairCode" TEXT,
    "pairExpiresAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "ip" TEXT,
    "version" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionScreen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sectorId" TEXT,
    "type" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductionSector_name_key" ON "ProductionSector"("name");

-- CreateIndex
CREATE INDEX "SectorAssignment_categoryId_idx" ON "SectorAssignment"("categoryId");

-- CreateIndex
CREATE INDEX "SectorAssignment_productId_idx" ON "SectorAssignment"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderProduction_orderId_key" ON "OrderProduction"("orderId");

-- CreateIndex
CREATE INDEX "OrderSector_sectorId_createdAt_idx" ON "OrderSector"("sectorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderSector_orderId_sectorId_key" ON "OrderSector"("orderId", "sectorId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionScreen_tokenHash_key" ON "ProductionScreen"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionScreen_pairCode_key" ON "ProductionScreen"("pairCode");

-- CreateIndex
CREATE INDEX "ProductionEvent_orderId_idx" ON "ProductionEvent"("orderId");

-- CreateIndex
CREATE INDEX "ProductionEvent_createdAt_idx" ON "ProductionEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "SectorAssignment" ADD CONSTRAINT "SectorAssignment_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SectorAssignment" ADD CONSTRAINT "SectorAssignment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SectorAssignment" ADD CONSTRAINT "SectorAssignment_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "ProductionSector"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderProduction" ADD CONSTRAINT "OrderProduction_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderSector" ADD CONSTRAINT "OrderSector_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderSector" ADD CONSTRAINT "OrderSector_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "ProductionSector"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionScreen" ADD CONSTRAINT "ProductionScreen_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "ProductionSector"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionEvent" ADD CONSTRAINT "ProductionEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionEvent" ADD CONSTRAINT "ProductionEvent_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "ProductionSector"("id") ON DELETE SET NULL ON UPDATE CASCADE;

