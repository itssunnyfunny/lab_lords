import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPayment, createStaff, createStudent, createTestWorld, createUser } from "@/tests/factories";
import { disconnectDatabase, resetDatabase, testPrisma } from "@/tests/setup/db";
import { readLockers, writeLocker } from "@/services/locker.service";
import { FeeCollectionService } from "@/services/feeCollection.service";

async function fixture() {
    const { user, branch } = await createTestWorld({ trialPlan: "STANDARD" });
    const student = await createStudent({ branchId: branch.id });
    const locker = await writeLocker(user.id, branch.id, { action: "create", label: "K-12" });
    const command = { action: "issue", key: randomUUID(), lockerId: locker.id, studentId: student.id, charge: { amount: 200, through: "2099-01-31" } };
    return { user, branch, student, locker, command };
}
describe("locker rentals", () => {
    beforeEach(resetDatabase); afterAll(disconnectDatabase);
    it("serializes issues, replays after return, and cannot return a replacement rental", async () => {
        const { user, branch, locker, command } = await fixture();
        const issue = () => writeLocker(user.id, branch.id, command);
        const [a, b] = await Promise.all([issue(), issue()]);
        expect(a).toEqual(b);
        await expect(writeLocker(user.id, branch.id, { ...command, charge: null })).rejects.toThrow(/already been used/);
        await expect(writeLocker(user.id, branch.id, { ...command, key: randomUUID() })).rejects.toThrow(/already been issued/);
        const release = { action: "return", lockerId: locker.id, rentalId: a.id };
        await writeLocker(user.id, branch.id, release);
        const current = await writeLocker(user.id, branch.id, { ...command, key: randomUUID(), charge: null });
        await writeLocker(user.id, branch.id, release);
        expect(await issue()).toEqual(a);
        expect(await testPrisma.lockerRental.findFirst({ where: { returnedAt: null } })).toMatchObject({ id: current.id });
        expect(await testPrisma.payment.count({ where: { type: "LOCKER_RENT" } })).toBe(1);
    });
    it("collects rent and a monthly fee together and preserves locker evidence on void", async () => {
        const { user, branch, student, command } = await fixture();
        await writeLocker(user.id, branch.id, command);
        const rent = await testPrisma.payment.findFirstOrThrow({ where: { branchId: branch.id, type: "LOCKER_RENT" } });
        const monthly = await createPayment({ branchId: branch.id, studentId: student.id, amount: 1000,
            periodStart: new Date("2020-01-01"), periodEnd: new Date("2020-02-01"), dueDate: new Date("2020-02-01") });
        const receipt = await FeeCollectionService.collect(user.id, branch.id, { studentId: student.id, paymentIds: [monthly.id, rent.id],
            amount: 1100, method: "CASH", reference: "", note: "", idempotencyKey: randomUUID() });
        expect(receipt.snapshot).toMatchObject({ allocations: [{ type: "MONTHLY", amount: 1000 }, { type: "LOCKER_RENT", lockerLabel: "K-12", amount: 100 }] });
        await FeeCollectionService.void(user.id, branch.id, receipt.id, "Correction");
        expect(await testPrisma.payment.findUnique({ where: { id: rent.id } })).toMatchObject({ status: "DUE", collectedAmount: 0 });
    });
    it("limits student shortcuts to the roster in the authorized branch and shows only their keys and vacancies", async () => {
        const a = await fixture(), other = await fixture();
        await expect(readLockers(a.user.id, a.branch.id, { studentId: other.student.id })).rejects.toMatchObject({ status: 404 });
        const second = await createStudent({ branchId: a.branch.id });
        await writeLocker(a.user.id, a.branch.id, { ...a.command, charge: null });
        await writeLocker(a.user.id, a.branch.id, { action: "create", label: "K-13" });
        const lookup = (studentId: string) => readLockers(a.user.id, a.branch.id, { studentId });
        expect(await lookup(a.student.id)).toMatchObject({ total: 2, available: 1, student: { name: a.student.name } });
        expect(await lookup(second.id)).toMatchObject({ total: 1, items: [{ label: "K-13" }] });
        expect(await readLockers(a.user.id, a.branch.id, { status: "issued" })).toMatchObject({ items: [{ label: "K-12" }] });
    });
    it("rejects foreign locker and student IDs and hides finances from restricted staff", async () => {
        const a = await fixture(), b = await fixture();
        await expect(writeLocker(a.user.id, a.branch.id, { ...a.command, studentId: b.student.id })).rejects.toThrow(/not found/i);
        await expect(writeLocker(a.user.id, a.branch.id, { ...a.command, lockerId: b.locker.id })).rejects.toThrow(/not found/i);
        const clerk = await createUser(), staff = await createStaff({ userId: clerk.id, branchId: a.branch.id });
        await testPrisma.staffPermissionOverride.create({ data: { staffId: staff.id, action: "VIEW_PAYMENTS", allowed: false } });
        await expect(writeLocker(clerk.id, a.branch.id, a.command)).rejects.toThrow(/permission/i);
        await writeLocker(a.user.id, a.branch.id, a.command);
        const history = await readLockers(clerk.id, a.branch.id, { view: "history", lockerId: a.locker.id });
        expect(history.items[0]).not.toHaveProperty("payment");
        await testPrisma.branch.update({ where: { id: a.branch.id }, data: { billingStatus: "ARCHIVED" } });
        await expect(writeLocker(a.user.id, a.branch.id, { action: "create", label: "new" })).rejects.toThrow();
    });
});
