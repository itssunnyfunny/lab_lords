CREATE TABLE "AdmissionIntakeLink" (
    "branchId" TEXT PRIMARY KEY REFERENCES "Branch"("id") ON DELETE CASCADE,
    "code" TEXT UNIQUE,
    "revision" INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE "AdmissionApplication" (
    "id" TEXT PRIMARY KEY,
    "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE CASCADE,
    "requestKey" TEXT NOT NULL,
    "approvalDecision" TEXT,
    "seatDecision" TEXT,
    "name" TEXT,
    "phone" TEXT,
    "preference" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "studentId" TEXT,
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "AdmissionApplication_studentId_branchId_fkey" FOREIGN KEY ("studentId","branchId") REFERENCES "Student"("id","branchId") ON DELETE RESTRICT,
    CONSTRAINT "AdmissionApplication_state" CHECK (
      ("status" = 'PENDING' AND "studentId" IS NULL AND "name" IS NOT NULL AND "phone" IS NOT NULL AND "reviewedAt" IS NULL) OR
      ("status" = 'DECLINED' AND "studentId" IS NULL AND "name" IS NULL AND "phone" IS NULL AND "reviewedAt" IS NOT NULL) OR
      ("status" IN ('NEEDS_SEAT','APPROVED') AND "studentId" IS NOT NULL AND "name" IS NULL AND "phone" IS NULL AND "reviewedAt" IS NOT NULL)
    )
);
CREATE UNIQUE INDEX "AdmissionApplication_branchId_requestKey_key" ON "AdmissionApplication" ("branchId","requestKey");
CREATE INDEX "AdmissionApplication_branchId_status_createdAt_idx" ON "AdmissionApplication" ("branchId","status","createdAt");
CREATE INDEX "AdmissionApplication_createdAt_idx" ON "AdmissionApplication" ("createdAt");
