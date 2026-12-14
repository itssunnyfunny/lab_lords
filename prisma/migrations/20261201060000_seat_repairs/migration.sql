-- AlterTable
ALTER TABLE "Seat" ADD COLUMN     "repairReason" TEXT,
ADD COLUMN     "repairRevision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Seat" ADD CONSTRAINT "Seat_repair_reason" CHECK (
  "repairRevision" >= 0 AND ("repairReason" IS NULL OR length(trim("repairReason")) BETWEEN 1 AND 160)
);

-- Protect mixed-version writers during rollout as well as application assignments.
CREATE FUNCTION check_seat_repair_on_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE blocked_reason TEXT;
BEGIN
  IF NEW."endDate" IS NOT NULL THEN RETURN NEW; END IF;
  SELECT "repairReason" INTO blocked_reason FROM "Seat"
    WHERE "id" = NEW."seatId" AND "branchId" = NEW."branchId" FOR SHARE;
  IF blocked_reason IS NOT NULL THEN
    RAISE EXCEPTION 'Seat is under repair' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER allocation_rejects_repair BEFORE INSERT OR UPDATE OF "seatId","endDate","branchId"
  ON "SeatAllocation" FOR EACH ROW EXECUTE FUNCTION check_seat_repair_on_assignment();

CREATE FUNCTION check_occupied_seat_before_repair() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."repairReason" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "SeatAllocation" WHERE "branchId" = NEW."branchId" AND "seatId" = NEW.id AND "endDate" IS NULL
  ) THEN RAISE EXCEPTION 'Release existing allocations before repair' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER repair_requires_empty_seat BEFORE UPDATE OF "repairReason" ON "Seat"
  FOR EACH ROW EXECUTE FUNCTION check_occupied_seat_before_repair();

-- CreateTable
CREATE TABLE "SeatRepairEvent" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "seatId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "reason" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatRepairEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeatRepairEvent_branchId_recordedAt_idx" ON "SeatRepairEvent"("branchId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeatRepairEvent_seatId_revision_key" ON "SeatRepairEvent"("seatId", "revision");

-- AddForeignKey
ALTER TABLE "SeatRepairEvent" ADD CONSTRAINT "SeatRepairEvent_seatId_branchId_fkey" FOREIGN KEY ("seatId", "branchId") REFERENCES "Seat"("id", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatRepairEvent" ADD CONSTRAINT "SeatRepairEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
