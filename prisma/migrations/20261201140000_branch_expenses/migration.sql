-- CreateTable
CREATE TABLE "BranchExpense" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paidOn" DATE NOT NULL,
    "note" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),
    "reversedBy" TEXT,
    "reason" TEXT,
    "fingerprint" TEXT NOT NULL,

    CONSTRAINT "BranchExpense_pkey" PRIMARY KEY ("id"),
    CHECK ("amount" > 0),
    CHECK (("reversedAt" IS NULL AND "reversedBy" IS NULL AND "reason" IS NULL)
       OR ("reversedAt" IS NOT NULL AND "reversedBy" IS NOT NULL AND "reason" IS NOT NULL AND length(trim("reason")) > 0))
);

-- CreateIndex
CREATE INDEX "BranchExpense_branchId_paidOn_id_idx" ON "BranchExpense"("branchId", "paidOn", "id");
CREATE UNIQUE INDEX "BranchExpense_branchId_actorId_requestId_key" ON "BranchExpense"("branchId", "actorId", "requestId");

-- AddForeignKey
ALTER TABLE "BranchExpense" ADD CONSTRAINT "BranchExpense_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchExpense" ADD CONSTRAINT "BranchExpense_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchExpense" ADD CONSTRAINT "BranchExpense_reversedBy_fkey" FOREIGN KEY ("reversedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
