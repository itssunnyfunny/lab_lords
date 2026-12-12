-- CreateTable
CREATE TABLE "BranchEnquiry" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "preference" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "nextContact" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "assigneeId" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "studentId" TEXT,
    "fingerprint" TEXT NOT NULL,
    "admissionDecision" TEXT,
    "convertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BranchEnquiry_pkey" PRIMARY KEY ("branchId","id"),
    CONSTRAINT "BranchEnquiry_state_check" CHECK (
      ("status" IN ('OPEN','CLOSED') AND "studentId" IS NULL AND "admissionDecision" IS NULL AND "convertedAt" IS NULL)
      OR ("status" = 'ADMITTED' AND "studentId" IS NOT NULL AND "admissionDecision" IS NOT NULL AND "convertedAt" IS NOT NULL)
    )
);

-- CreateIndex
CREATE INDEX "BranchEnquiry_branchId_status_nextContact_idx" ON "BranchEnquiry"("branchId", "status", "nextContact");
CREATE UNIQUE INDEX "BranchEnquiry_branchId_studentId_key" ON "BranchEnquiry"("branchId","studentId");

-- AddForeignKey
ALTER TABLE "BranchEnquiry" ADD CONSTRAINT "BranchEnquiry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchEnquiry" ADD CONSTRAINT "BranchEnquiry_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchEnquiry" ADD CONSTRAINT "BranchEnquiry_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchEnquiry" ADD CONSTRAINT "BranchEnquiry_studentId_branchId_fkey" FOREIGN KEY ("studentId", "branchId") REFERENCES "Student"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE TABLE "BranchEnquiryCallback" (
    "branchId" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "action" TEXT NOT NULL CHECK ("action" IN ('reschedule','close')),
    "outcome" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("branchId","enquiryId","version"),
    FOREIGN KEY ("branchId","enquiryId") REFERENCES "BranchEnquiry"("branchId","id") ON DELETE CASCADE ON UPDATE CASCADE
);
