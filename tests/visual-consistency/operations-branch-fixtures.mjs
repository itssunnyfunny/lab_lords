// Synthetic previews only. No application service or provider is imported.
import { existsSync } from "node:fs";

const branch = "/api/branches/pilot";
const analytics = "/api/analytics/branch/pilot";
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const day = value => value?.slice(0, 10);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const label = value => value[0] + value.slice(1).toLowerCase().replaceAll("_", " ");

function cycle(fee, now) {
    // Keep the partial balance from the previous cycle and the other sample
    // fees in this cycle, so the real page's default month always has records.
    const date = new Date(now + "T00:00:00Z");
    date.setUTCDate(1);
    if (fee.id === "payment-july") date.setUTCMonth(date.getUTCMonth() - 1);
    const start = date.toISOString();
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).toISOString();
    const due = start.slice(0, 8) + String(Math.min(Number(now.slice(-2)), Number(day(fee.dueDate).slice(-2)))).padStart(2, "0");
    return { ...fee, periodStart: start, periodEnd: end, dueDate: due + "T00:00:00.000Z",
        paidAt: fee.paidAt ? due + "T08:00:00.000Z" : null };
}

export function paginate(items, params, maximum = 100) {
    const start = params.get("cursor") ? items.findIndex(row => row.id === params.get("cursor")) + 1 : 0;
    const limit = Math.max(1, Math.min(maximum, Number(params.get("limit")) || 50));
    const page = items.slice(start, start + limit);
    return { items: page, total: items.length, nextCursor: start + limit < items.length ? page.at(-1).id : null };
}

function attendanceRows(students, date, now) {
    return students.filter(student => student.status === "ACTIVE").map((student, index) => {
        const present = date === now && index < 2;
        const at = date + "T04:00:00.000Z";
        const actor = { name: "Ananya Sharma" };
        const mark = present ? { date, status: "PRESENT", version: 1, note: null, updatedAt: at, correctedAt: null, source: "MANUAL", actor } : null;
        const visit = present ? { id: "visit-" + student.id, date, timezone: "Asia/Kolkata", checkIn: at,
            checkOut: index === 0 ? date + "T07:00:00.000Z" : null, source: "MANUAL", version: 1, note: null, correctedAt: null, voidedAt: null, actor } : null;
        return { id: student.id, name: student.name, phone: student.phone, status: student.status,
            currentAllocations: (student.seatAllocations || []).filter(a => !a.endDate).map(a => ({ seat: a.seat.label, shift: a.shift.name })),
            attendance: mark?.status || "NOT_MARKED", mark, visits: visit ? [visit] : [], openVisit: visit && !visit.checkOut ? visit : null };
    });
}

function report(kind, params, students, fees, attendance, now) {
    let columns, entries;
    if (kind === "students") {
        columns = ["Student name", "Status", "Joining date"];
        entries = students.map(s => ({ date: day(s.joinedAt), status: s.status, cells: [s.name, label(s.status), day(s.joinedAt)] }));
    } else if (kind === "attendance") {
        columns = ["Student name", "Attendance date", "Status", "Source"];
        entries = attendance.filter(row => row.mark).map(row => ({ date: row.mark.date, status: row.attendance,
            cells: [row.name, row.mark.date, label(row.attendance), "Manual"] }));
    } else {
        columns = ["Student name", "Fee type", "Period start", "Period end", "Fee date", "Original fee", "Collected amount", "Waived amount", "Remaining balance", "Status"];
        entries = fees.map(fee => ({ date: day(fee.dueDate), status: fee.status, cells: [fee.student.name, label(fee.type),
            day(fee.periodStart), day(fee.periodEnd), day(fee.dueDate), fee.amount, fee.collectedAmount, fee.waivedAmount,
            fee.amount - fee.collectedAmount - fee.waivedAmount, label(fee.status)] }));
    }
    const rows = entries.filter(row => (!params.get("from") || row.date >= params.get("from")) && (!params.get("through") || row.date <= params.get("through"))
        && (!params.get("status") || params.get("status") === "ALL" || row.status === params.get("status"))
        && row.cells[0].toLowerCase().includes((params.get("search") || "").trim().toLowerCase())).map(row => row.cells);
    return { columns, rows, count: rows.length, asOf: now + "T08:00:00.000Z" };
}

function financials(fees) {
    const billed = sum(fees, "amount"), collected = sum(fees, "collectedAmount"), waived = sum(fees, "waivedAmount");
    return { monthlyRevenue: billed, dueAmount: billed - collected - waived, paidAmount: collected,
        collectionRate: billed ? collected / billed * 100 : null };
}

function trends(params, fees, occupancy) {
    const from = new Date(params.get("from")), through = new Date(params.get("to"));
    if (!Number.isFinite(+from) || !Number.isFinite(+through) || through < from) return [];
    const points = [];
    for (const current = new Date(from); current <= through && points.length < 1100; current.setUTCDate(current.getUTCDate() + 1)) {
        const date = current.toISOString();
        if (params.get("type") === "seat") points.push({ date, value: occupancy, category: "Occupied" });
        else {
            const { monthlyRevenue, dueAmount, paidAmount } = financials(fees.filter(row => day(row.dueDate) <= day(date)));
            for (const [category, value] of [["Revenue", monthlyRevenue], ["Collected", paidAmount], ["Pending", dueAmount]]) points.push({ date, category, value });
        }
    }
    return points;
}

// Fixed example shared by the visual sweep and the standalone reporting suite.
export const sampleBranchReport = {
    version: "2.0",
    meta: { branchId: "pilot", branchName: "Shanti Study Library", asOf: "2026-09-28T06:00:00.000Z",
        timezone: "Asia/Kolkata", paymentGraceDays: 3 },
    snapshot: {
        students: { active: 18, inactive: 3, unseated: 2 },
        seats: { capacity: 24, used: 17, shifts: [
            { name: "Evening", used: 5, capacity: 12 }, { name: "Morning", used: 12, capacity: 12 },
        ] },
        fees: { outstanding: 7600, overdue: 4200, overdueFees: 4, overdueStudents: 3,
            activeOverdueStudents: 3, oldestDaysBeyondGrace: 9, upcoming: 5800, upcomingFees: 5 },
        collections: { month: 24800, recent: 8600, previous: 6400 },
        followUpsDue: 2,
    },
    report: { health: "REVIEW", priorities: ["OVERDUE", "FOLLOW_UPS", "SEATING", "UPCOMING"],
        commentary: {
            observation: "Overdue fees remain open while one shift has room for more students.",
            question: "Would the quieter shift suit students looking for a seat?",
        } },
    hasPendingChanges: false,
    nextAllowedCallAt: "2026-09-28T06:05:00.000Z",
};

// The paired preview starts each process in its own checkout. Older reference
// pages still need the original response, exclusively in this synthetic harness.
function referenceReport(summary, roster, fees, now) {
    const { paidAmount, dueAmount } = financials(fees);
    const report = { healthScore: "MODERATE_RISK", executiveSummary: "Collections need follow-up while seats remain available.",
        priorityFocus: "Review outstanding student fees.", keyFindings: ["Open balances are visible in Payments.", "Available seats are listed by shift."],
        financialAnalysis: { observation: "Recorded collections total ₹" + paidAmount + ".", riskLevel: "MODERATE" },
        utilizationAnalysis: { observation: summary.assignedSeats + " of " + summary.totalSeats + " shift slots are occupied.", riskLevel: "LOW" },
        studentActivityAnalysis: { observation: summary.activeStudents + " students are active.", riskLevel: "LOW" },
        suggestedActions: [{ action: "FOLLOW_UP_OVERDUE_PAYMENTS", reason: "Review recorded balances with the branch owner." }],
        generatedAt: now + "T08:00:00Z" };
    const due = fees.filter(fee => fee.status === "DUE");
    return { report, meta: { branchId: "pilot", branchName: "Shanti Study Library", generatedAt: report.generatedAt }, hasPendingChanges: false,
        snapshot: { branchName: "Shanti Study Library", asOf: report.generatedAt,
            seats: { total: summary.totalSeats, occupied: summary.assignedSeats, available: summary.totalSeats - summary.assignedSeats,
                utilizationPercent: summary.occupancyRate, shiftBreakdown: summary.seatDetails?.shifts || [] },
            students: { total: roster.length, active: summary.activeStudents, inactive: roster.length - summary.activeStudents },
            payments: { dueCount: due.length, paidCount: fees.filter(f => f.status === "PAID").length, overdueCount: due.length, overdueAmount: dueAmount } },
        risks: { total: due.length ? 1 : 0, items: due.length ? [{ type: "OVERDUE_COLLECTIONS", severity: "MEDIUM", explanation: "Recorded balances remain outstanding." }] : [] } };
}

function aiReport(summary, roster, fees, receipts, now, followUpChanges) {
    if (!existsSync("ai/contracts/branchReport.ts")) return referenceReport(summary, roster, fees, now);
    const { paymentGraceDays } = sampleBranchReport.meta;
    const due = fees.filter(fee => fee.status === "DUE");
    const daysLate = fee => (Date.parse(now) - Date.parse(day(fee.dueDate))) / 86_400_000 - paymentGraceDays;
    const overdue = due.filter(fee => daysLate(fee) > 0);
    const debtors = new Set(overdue.map(fee => fee.studentId));
    const active = roster.filter(student => student.status === "ACTIVE");
    const activeOverdueStudents = active.filter(student => debtors.has(student.id)).length;
    // Every pilot allocation belongs to a different active student, including
    // the busy scenario whose additional allocations live on the seats.
    const unseated = Math.max(0, active.length - summary.assignedSeats);
    const followUpsDue = due.filter(fee => {
        const change = followUpChanges.get(fee.id);
        return !change || (!change.completedAt && change.nextFollowUpAt && day(change.nextFollowUpAt) <= now);
    }).length;
    const priorities = [];
    if (overdue.length) priorities.push("OVERDUE");
    if (followUpsDue) priorities.push("FOLLOW_UPS");
    if (unseated) priorities.push("SEATING");
    const shifts = summary.seatDetails.shifts.map(({ shiftName, used, capacity }) => ({ name: shiftName, used, capacity }));
    if (!unseated && summary.assignedSeats < summary.totalSeats && shifts.some(s => s.capacity && s.used === s.capacity)) priorities.push("SHIFT_MIX");
    const urgent = overdue.length > 5 || activeOverdueStudents * 10 > active.length * 3;
    // Move the sample receipt history together so the most recent receipt
    // falls yesterday. Partial collections count even when the fee is open.
    const latest = Math.max(...receipts.map(row => Date.parse(day(row.collectedAt))));
    const collected = (from, through) => sum(receipts.filter(row => {
        const age = 1 + (latest - Date.parse(day(row.collectedAt))) / 86_400_000;
        return age >= from && age <= through;
    }), "amount");
    return {
        ...sampleBranchReport,
        meta: { ...sampleBranchReport.meta, asOf: new Date().toISOString() },
        nextAllowedCallAt: new Date().toISOString(),
        snapshot: {
            students: { active: active.length, inactive: roster.length - active.length, unseated },
            seats: { capacity: summary.totalSeats, used: summary.assignedSeats, shifts },
            fees: { outstanding: financials(due).dueAmount, overdue: financials(overdue).dueAmount,
                overdueFees: overdue.length, overdueStudents: debtors.size, activeOverdueStudents,
                oldestDaysBeyondGrace: Math.max(0, ...overdue.map(daysLate)), upcoming: 0, upcomingFees: 0 },
            collections: { month: collected(1, Number(now.slice(-2)) - 1), recent: collected(1, 7), previous: collected(8, 14) },
            followUpsDue,
        },
        report: { health: urgent ? "URGENT" : priorities.length ? "REVIEW" : roster.length ? "STEADY" : "EMPTY",
            priorities, commentary: null },
    };
}

export function operationsBranchFixtures() {
    const followUpChanges = new Map();
    return { read, mutation };

    // The enclosing Vite plugin supplies a read function bound to the incoming
    // scenario, language and role. Only matched paths request additional data.
    async function read(url, source, loadCheckoutModule) {
        const path = url.pathname, params = url.searchParams, now = today();
        const fees = async () => (await source(branch + "/payments")).items.map(fee => cycle(fee, now));
        const students = async () => (await source(branch + "/students")).items;
        if (path === branch + "/search") {
            const [{ buildTopSearchResults }, access, roster, payments, shifts, seats] = await Promise.all([
                loadCheckoutModule("@/lib/topSearch"), source(branch + "/access"), students(), fees(),
                source(branch + "/shifts"), source(branch + "/seats"),
            ]);
            return buildTopSearchResults({ branchId: "pilot", query: params.get("q") || "", access,
                students: roster, payments, shifts, seats: seats.items || seats, limitPerGroup: Number(params.get("limit")) || 5 });
        }
        if (path === branch + "/payments") {
            let rows = await fees();
            for (const key of ["status", "studentId", "type"]) if (params.get(key)) rows = rows.filter(row => row[key] === params.get(key));
            if (params.get("month")) rows = rows.filter(row => row.periodStart.slice(0, 7) === params.get("month"));
            return paginate(rows, params);
        }
        if (path === branch + "/shifts") return (await source(path)).map(row => ({ status: "ACTIVE", ...row }));
        const receipt = path.match(/^\/api\/branches\/pilot\/collections\/(existing-[\w-]+)$/);
        if (receipt) return (await source(branch + "/collections")).items.find(row => row.id === receipt[1]);
        if (path === branch + "/basic-overview" || path === analytics + "/snapshot" || path === analytics + "/trends" || path === "/api/ai/branch/pilot") {
            const [snapshot, access, allFees] = await Promise.all([source(analytics + "/snapshot"), source(branch + "/access"), fees()]);
            const money = financials(allFees);
            if (path.endsWith("/basic-overview")) return { branchId: "pilot", today: now, activeStudents: snapshot.activeStudents,
                money: access.permissions.view_payments ? { collectedThisMonth: money.paidAmount, pendingDues: money.dueAmount } : null };
            if (path === "/api/ai/branch/pilot") {
                const receipts = (await source(branch + "/collections")).items;
                return aiReport(snapshot, await students(), allFees, receipts, now, followUpChanges);
            }
            const scope = params.get("period") === "month" ? allFees.filter(f => f.periodStart.startsWith(now.slice(0, 7))) : allFees;
            if (path.endsWith("/trends")) return trends(params, scope, snapshot.occupancyRate);
            const nonfinancial = { ...snapshot };
            for (const field of ["monthlyRevenue", "dueAmount", "paidAmount", "collectionRate"]) delete nonfinancial[field];
            return { ...nonfinancial, timezone: "Asia/Kolkata", period: params.get("period") || "month",
                financialAccess: access.permissions.view_payments, ...(access.permissions.view_payments ? financials(scope) : {}) };
        }
        if (path === branch + "/attendance") {
            const roster = await students(), date = params.get("date") || now;
            const rows = attendanceRows(roster, date, now), shifts = await source(branch + "/shifts");
            if (params.has("studentId")) {
                const student = roster.find(s => s.id === params.get("studentId"));
                if (!student) return undefined;
                const row = rows.find(r => r.id === student.id);
                const from = params.get("from") || now, to = params.get("to") || now, show = now >= from && now <= to;
                return { student: { id: student.id, name: student.name, status: student.status }, today: now, from, to, timezone: "Asia/Kolkata",
                    marks: show && row?.mark ? [row.mark] : [], visits: show ? row?.visits || [] : [], audits: [], nextCursor: null, auditNextCursor: null, qr: null };
            }
            const search = (params.get("search") || "").trim().toLowerCase();
            const shift = shifts.find(s => s.id === params.get("shiftId"));
            const filtered = rows.filter(row => (!search || (row.name + " " + row.phone).toLowerCase().includes(search))
                && (!shift || row.currentAllocations.some(a => a.shift === shift.name)) && (params.get("open") !== "true" || row.openVisit)
                && (!params.get("status") || params.get("status") === "ALL" || params.get("status") === row.attendance));
            return { ...paginate(filtered, params, 2), today: now, date, timezone: "Asia/Kolkata", shifts,
                counts: { attended: rows.filter(r => r.mark).length, absent: 0, notMarked: rows.filter(r => !r.mark).length, open: rows.filter(r => r.openVisit).length } };
        }
        if (path === branch + "/reports") {
            const roster = await students();
            return report(params.get("kind") || "fees", params, roster, await fees(), attendanceRows(roster, now, now), now);
        }
        if (path === branch + "/dashboard/follow-ups") {
            const due = (await fees()).filter(fee => fee.status === "DUE");
            const rows = due.map(fee => ({ id: "followup-" + fee.id, studentId: fee.studentId, studentName: fee.student.name, phone: fee.student.phone,
                type: fee.type, periodStart: fee.periodStart, note: "Requested a reminder about the balance.", outcome: "PROMISED_PAYMENT",
                nextFollowUpAt: now + "T08:00:00Z", completedAt: null, updatedAt: now + "T06:00:00Z", ...followUpChanges.get(fee.id) }));
            const pending = rows.filter(row => !row.completedAt);
            let selected = params.get("filter") === "COMPLETED" ? rows.filter(row => row.completedAt)
                : params.get("filter") === "DUE" ? pending.filter(row => row.nextFollowUpAt && day(row.nextFollowUpAt) <= now) : rows;
            if (params.get("followUpId")) selected = selected.filter(row => row.id === params.get("followUpId"));
            const search = (params.get("search") || "").toLowerCase();
            return { ...paginate(selected.filter(row => row.studentName.toLowerCase().includes(search)), params),
                counts: { pending: pending.length, dueToday: pending.filter(row => day(row.nextFollowUpAt) === now).length, completed: rows.length - pending.length } };
        }
        const enrollment = path.match(/^\/api\/branches\/pilot\/students\/([^/]+)\/enrollments$/);
        if (enrollment) {
            const student = (await students()).find(row => row.id === enrollment[1]);
            if (!student) return undefined;
            const dates = { startedAt: student.joinedAt, billingStartAt: student.joinedAt };
            return { originalJoinedAt: student.joinedAt, current: student.status === "ACTIVE" ? dates : null,
                items: [{ ...dates, id: "enrollment-" + student.id, endedAt: student.status === "ACTIVE" ? null : student.updatedAt }], nextCursor: null, total: 1 };
        }
        const audit = path.match(/^\/api\/payments\/([^/]+)\/audit-log$/);
        if (audit) {
            const fee = (await fees()).find(row => row.id === audit[1]);
            if (!fee) return undefined;
            return fee.collectedAmount ? [{ id: "audit-" + fee.id, paymentId: fee.id, action: "FEE_COLLECTED", createdAt: fee.updatedAt,
                details: { amount: fee.collectedAmount, from: "DUE", to: fee.status, method: "UPI" },
                user: { id: "pilot-owner", name: "Ananya Sharma", email: "owner@example.test" } }] : [];
        }
        return undefined;
    }

    function mutation(url, method) {
        const match = url.pathname.match(/^\/api\/branches\/pilot\/dashboard\/follow-ups\/followup-(payment-july|payment-august|busy-fee-\d+)$/);
        if (!match || method !== "PATCH") return;
        return body => {
            const updatedAt = new Date().toISOString();
            followUpChanges.set(match[1], { note: body.note, outcome: body.outcome, nextFollowUpAt: body.nextFollowUpAt || null,
                completedAt: body.completed ? updatedAt : null, updatedAt });
            return { status: 200, json: { updatedAt } };
        };
    }
}
