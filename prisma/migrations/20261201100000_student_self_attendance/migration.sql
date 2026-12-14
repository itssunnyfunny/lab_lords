ALTER TABLE "AttendanceVisit" ADD COLUMN "selfCheckedIn" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "StudentAttendanceLink" (
  "studentId" TEXT PRIMARY KEY,
  "branchId" TEXT NOT NULL,
  "memberUserId" TEXT UNIQUE,
  "inviteHash" TEXT UNIQUE,
  "inviteExpiresAt" TIMESTAMP(3),
  "managedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudentAttendanceLink_invite_shape" CHECK (
    ("inviteHash" IS NULL) = ("inviteExpiresAt" IS NULL) AND
    ("memberUserId" IS NULL OR "inviteHash" IS NULL)
  ),
  FOREIGN KEY ("studentId", "branchId") REFERENCES "Student"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("memberUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("managedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "StudentAttendanceLink_branchId_idx" ON "StudentAttendanceLink"("branchId");
CREATE UNIQUE INDEX "StudentAttendanceLink_studentId_branchId_key" ON "StudentAttendanceLink"("studentId","branchId");

CREATE TABLE "AttendanceReceptionCode" (
  "branchId" TEXT PRIMARY KEY REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "issuedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
