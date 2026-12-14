-- CreateTable
CREATE TABLE "ShiftWaitlistEntry" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "studentId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "alternatives" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "offerUntil" TEXT,
    "outcome" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "fingerprint" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShiftWaitlistEntry_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ShiftWaitlistEntry"
  ADD CONSTRAINT "Waitlist_status" CHECK ("status" IN ('WAITING','OFFERED','CLOSED','SEATED')),
  ADD CONSTRAINT "Waitlist_confirmation" CHECK (("status" = 'SEATED') = ("studentId" IS NOT NULL));

CREATE UNIQUE INDEX "Waitlist_active_person_shift" ON "ShiftWaitlistEntry"
  ("branchId", "shiftId", lower("name"), "phone") WHERE "status" IN ('WAITING','OFFERED');

-- CreateIndex
CREATE INDEX "ShiftWaitlistEntry_branchId_shiftId_status_createdAt_idx" ON "ShiftWaitlistEntry"("branchId", "shiftId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "ShiftWaitlistEntry" ADD CONSTRAINT "ShiftWaitlistEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftWaitlistEntry" ADD CONSTRAINT "ShiftWaitlistEntry_shiftId_branchId_fkey" FOREIGN KEY ("shiftId", "branchId") REFERENCES "Shift"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftWaitlistEntry" ADD CONSTRAINT "ShiftWaitlistEntry_studentId_branchId_fkey" FOREIGN KEY ("studentId", "branchId") REFERENCES "Student"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftWaitlistEntry" ADD CONSTRAINT "ShiftWaitlistEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
