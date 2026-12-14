ALTER TYPE "PaymentType" ADD VALUE 'LOCKER_RENT';

CREATE TABLE "Locker" (
    "id" TEXT PRIMARY KEY,
    "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    UNIQUE ("id", "branchId"),
    UNIQUE ("branchId", "label")
);

CREATE TABLE "LockerRental" (
    "id" TEXT PRIMARY KEY,
    "branchId" TEXT NOT NULL,
    "lockerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "issuedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "returnedAt" TIMESTAMP(3),
    "returnedById" TEXT REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "issueKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "paymentId" TEXT,
    FOREIGN KEY ("lockerId", "branchId") REFERENCES "Locker"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY ("studentId", "branchId") REFERENCES "Student"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY ("paymentId", "studentId", "branchId") REFERENCES "Payment"("id", "studentId", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
    UNIQUE ("branchId", "issuedById", "issueKey"),
    UNIQUE ("paymentId", "studentId", "branchId"),
    CHECK (("returnedAt" IS NULL) = ("returnedById" IS NULL)),
    CHECK ("returnedAt" IS NULL OR "returnedAt" >= "issuedAt")
);
CREATE UNIQUE INDEX "LockerRental_open_locker" ON "LockerRental" ("lockerId") WHERE "returnedAt" IS NULL;
CREATE INDEX "LockerRental_lockerId_issuedAt_id_idx" ON "LockerRental" ("lockerId", "issuedAt", "id");
