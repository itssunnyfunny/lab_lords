import { createDashboardSetup, createReviewSettings, createReviewStaff, createReviewTasks, organizationSnapshot } from "./operations-sample-data.mjs";
import { createCompletionImport } from "./completion-import-fixture.mjs";
import { paginate } from "./operations-branch-fixtures.mjs";

const base = "/api/branches/pilot";
const orgBase = "/api/organizations/org-pilot";
const { account, branch, org, billingOverview, operation } = createReviewSettings([]);
const staff = createReviewStaff();
const { rows: tasks, sourceItems } = createReviewTasks();
tasks.push({ ...tasks[0], id: "task-renewal-review", title: "Review tomorrow’s renewals", dueAt: null });
const setup = createDashboardSetup();
const dashboardSettings = { utilizationThreshold: 30 };
const branchCounts = { seats: 8, students: 4, shifts: 2, payments: 3, staff: staff.length };
const snapshot = structuredClone(organizationSnapshot);
snapshot.students = { active: 3, inactive: 1, total: 4 };
snapshot.branches[0].snapshot.students.status = snapshot.students;
const imports = ["guided", "unmarked", "november"].map(kind => createCompletionImport(kind));
const archivedRegisters = Array.from({ length: 7 }, (_, index) => {
    const month = String(7 - index).padStart(2, "0");
    return { id: "archive-2026-" + month, fileName: "Attendance register 2026-" + month + ".csv",
        status: "ANALYZED", sourceType: "CSV", goal: "STUDENTS", sourceConfiguration: {},
        updatedAt: "2026-" + month + "-28T06:00:00.000Z" };
});
const updatedAt = "2026-09-28T06:00:00.000Z";
const recipes = [{ id: "recipe-register", name: "Student register", revision: 1, goal: "STUDENTS",
    sourceType: "CSV", sourceFingerprint: "sample-register", sourceColumns: ["Name"], entityTypes: ["STUDENT"],
    columnMappings: [{ sourceColumn: "Name", targetField: "student.name" }], useCount: 1,
    lastUsedAt: updatedAt, createdAt: updatedAt, updatedAt }];
const invoice = { id: "invoice-pilot", status: "PAID", amountSubunits: 29900, currency: "INR",
    paidAt: updatedAt, createdAt: updatedAt, providerMode: "TEST" };
const providerHold = "Live WhatsApp connections and delivery are unavailable in the local sample workspace.";
const invites = [{ id: "invite-pilot", token: "invite-pilot", role: "STAFF", email: "desk@example.test",
    createdAt: "2026-09-22T09:30:00Z", expiresAt: "2027-12-31T23:59:59Z", acceptedAt: null }];
const assignees = [{ id: "synthetic-owner", name: "Aditi Sharma" }, { id: "synthetic-manager", name: "Rohan Patel" }];
function fail(message, status = 404) { throw Object.assign(new Error(message), { status }); }
function inviteBy(token) { return invites.find(invite => invite.token === token) || fail("This sample invitation was not found."); }
function page(items) { return { items, total: items.length, nextCursor: null }; }
function publicOrigin(request) { return new URL("http://" + (request?.headers?.host || "127.0.0.1")).origin; }
function inviteLink(invite, request) { return { ...invite, inviteUrl: publicOrigin(request) + "/invite/" + invite.token }; }

export function operationsSupportRead(url, request, loadCheckoutModule) {
    const path = url.pathname;
    if (path === "/api/users/me") return account;
    if (path === "/api/organizations") return [org];
    if (path === orgBase) return org;
    if (path === orgBase + "/branches") return [{ ...branch, _count: branchCounts }];
    if (path === orgBase + "/billing") return loadCheckoutModule("@/lib/billingPlans").then(({ publicBillingPlans }) =>
        ({ ...billingOverview, plans: publicBillingPlans(), invoices: [invoice] }));
    if (path === orgBase + "/billing/history") return billingOverview.history;
    if (path === orgBase + "/billing/invoices") return page([invoice]);
    if (path === orgBase + "/billing/mutations/" + operation.id) return {
        operation, processingUrl: "/account/billing/org-pilot/processing/" + operation.id + "?branchId=pilot",
    };
    if (path === "/api/analytics/org/org-pilot/snapshot") return snapshot;
    if (path === base) return { ...branch, organizationId: org.id, staff, _count: branchCounts };
    if (path === base + "/billing") return { organizationId: org.id, branchStatus: "ACTIVE", inheritedPlan: "Standard",
        billingState: billingOverview.experience.customerMessage, accessMode: "FULL", billingUrl: "/account/billing?organizationId=org-pilot&branchId=pilot" };
    if (path === orgBase + "/whatsapp/config") return { enabled: true, providerMode: "TEST", appId: null,
        embeddedSignupConfigId: null, graphApiVersion: null, connectionAvailability: "DISABLED", safeReason: providerHold };
    if (path === orgBase + "/whatsapp/senders") return { enabled: true, canManage: false,
        operationsUiEnabled: false, safeReason: providerHold, senders: [] };
    if (path === orgBase + "/whatsapp/branch-assignments") return { enabled: true, canManage: false, operationsUiEnabled: false,
        serviceNoticesEnabled: false, safeReason: providerHold, assignment: null, availableSenders: [] };
    if (path === base + "/whatsapp/settings") return null;
    if (path === base + "/whatsapp/messages") return page([]);
    if (path.startsWith(base + "/whatsapp/recipients/student/")) {
        const id = path.split("/").at(-1);
        if (!["student-aarav", "student-nisha", "student-meera", "student-ravi"].includes(id)) fail("Sample student unavailable.");
        return { studentId: id, studentStatus: id === "student-ravi" ? "INACTIVE" : "ACTIVE",
            studentMaskedPhone: null, maskedPhone: null, assignedSender: null, recipient: null };
    }
    if (path === base + "/whatsapp/report-subscription" || path === orgBase + "/whatsapp/report-subscription") {
        return { operationsUiEnabled: false, subscription: null };
    }
    if (path === base + "/staff") return page(staff);
    if (path === base + "/staff-invites") return invites.filter(row => !row.acceptedAt).map(row => inviteLink(row, request));
    if (/^\/api\/invites\/[^/]+$/.test(path)) {
        const invite = inviteBy(path.split("/").pop());
        return { branchName: branch.name, organizationName: org.name, role: invite.role, expiresAt: invite.expiresAt, acceptedAt: invite.acceptedAt };
    }
    if (path === base + "/dashboard/tasks") {
        const status = url.searchParams.get("status");
        const q = (url.searchParams.get("search") || "").toLowerCase();
        const id = url.searchParams.get("taskId");
        const items = tasks.filter(row => id ? row.id === id : (!status || status === "ALL" || row.status === status) && row.title.toLowerCase().includes(q));
        return { ...paginate(items, url.searchParams, 2), assignees };
    }
    if (path === base + "/dashboard/notifications") return { items: sourceItems, unreadCount: sourceItems.filter(row => !row.read).length };
    if (path === base + "/dashboard/settings") return dashboardSettings;
    if (path === base + "/dashboard/expectations" || path === base + "/dashboard/terms") {
        const rows = path.endsWith("terms") ? setup.terms : setup.expectations;
        return { ...page(rows), students: setup.students, studentNextCursor: null, studentTotal: setup.students.length,
            selectedStudent: setup.students.find(s => s.id === url.searchParams.get("studentId")) || null,
            selectedItem: rows.find(s => s.id === url.searchParams.get("itemId") || s.studentId === url.searchParams.get("studentId")) || null };
    }
    if (path === base + "/import-recipes") return recipes;
    if (path === base + "/import-sessions") return imports.map(sample => {
        const detail = sample.detail(url);
        return { id: sample.sessionId, branchId: branch.id, status: detail.status, fileName: detail.fileName,
            isCurrentExperience: detail.sourceConfiguration.experience === "GUIDED_SETUP_V2", sourceType: detail.sourceType ?? "CSV",
            goal: detail.goal ?? "FULL", engineVersion: detail.engineVersion ?? 1, draftRevision: detail.draftRevision ?? 1,
            activeEvaluationRevision: detail.activeEvaluationRevision ?? null, archivedAt: null,
            summary: detail.summary ?? null, createdAt: updatedAt, updatedAt };
    }).concat(archivedRegisters.map(row => ({ ...row, branchId: branch.id, isCurrentExperience: false, createdAt: row.updatedAt })));
    if (path === base + "/import-sessions/template") return sampleTemplate(url);
    if (path === base + "/import-runs/run-completion" && imports[0].state.run) return imports[0].state.run;
    if (path.startsWith(base + "/import-sessions/")) {
        const id = path.slice((base + "/import-sessions/").length).split("/")[0];
        const archive = archivedRegisters.find(row => row.id === id);
        if (archive && path === base + "/import-sessions/" + id) return archive;
        const row = imports.find(sample => id === sample.sessionId);
        if (row) {
            const result = row.respond(url, "GET");
            if (result.status >= 400) fail(result.json.error, result.status);
            return result.json;
        }
    }
}

export function operationsSupportMutation(url, method) {
    const path = url.pathname;
    if (path === "/api/users/me" && method === "PATCH") return body => {
        for (const field of ["name", "phone", "interfaceLanguage", "documentLanguage", "timezone", "locale",
            "dateFormat", "densityPreference", "defaultMessageLanguage", "defaultLandingPage"]) {
            if (typeof body[field] === "string") account[field] = body[field];
        }
        return { status: 200, json: account };
    };
    if (method === "DELETE" && path.startsWith(base + "/staff-invites/")) return () => {
        const index = invites.findIndex(row => row.id === path.split("/").pop() && !row.acceptedAt);
        if (index < 0) fail("This sample invitation was not found.");
        invites.splice(index, 1);
        return { status: 200, json: { success: true } };
    };
    if (path === base + "/dashboard/settings" && method === "POST") return body => {
        if (!Number.isInteger(body.utilizationThreshold) || body.utilizationThreshold < 0 || body.utilizationThreshold > 100)
            fail("Enter a whole percentage between zero and 100.", 400);
        dashboardSettings.utilizationThreshold = body.utilizationThreshold;
        return { status: 200, json: { success: true } };
    };
    if (path.startsWith(base + "/whatsapp/") || path.startsWith(orgBase + "/whatsapp/"))
        return () => fail(providerHold, 422);
    if (path.startsWith(orgBase + "/billing/"))
        return () => fail("Payment, subscription and provider changes are unavailable in the local sample workspace.", 422);
    if (path === base + "/import-sessions" && method === "POST") fail("Open the sample import from Recent imports. Uploading another register requires the connected application.", 422);
    if (path.startsWith(base + "/import-sessions/")) {
        const id = path.slice((base + "/import-sessions/").length).split("/")[0];
        const row = imports.find(sample => sample.sessionId === id);
        if (id !== "session-guided") return () => fail("This sample import is read-only.", 422);
        if (row) return (body, request) => {
            const result = row.respond(url, method, body, request.headers?.["idempotency-key"]);
            return { status: result.status ?? 200, json: result.json };
        };
    }
    if (method === "DELETE" && path.startsWith(base + "/import-recipes/")) return () => {
        const index = recipes.findIndex(row => row.id === path.split("/").at(-1));
        if (index < 0) fail("Sample recipe unavailable.");
        recipes.splice(index, 1);
        return { status: 200, json: { deleted: true } };
    };
    if (method === "POST" && /^\/api\/invites\/[^/]+\/accept$/.test(path)) return () => {
        const row = inviteBy(path.split("/").at(-2));
        row.acceptedAt = new Date().toISOString();
        return { status: 200, json: { success: true, branchId: branch.id } };
    };
}

async function sampleTemplate(url) {
    const goal = url.searchParams.get("goal");
    if (!["STUDENTS", "STUDENTS_ALLOCATIONS", "FULL"].includes(goal)) fail("Choose a valid import goal.", 400);
    const headers = ["Student name", "Joined date", "Monthly fee"];
    const example = ["Sample Student", "2026-08-15", "1400"];
    if (goal !== "STUDENTS") { headers.push("Seat", "Shift"); example.push("A2", "Morning"); }
    if (goal === "FULL") { headers.push("Payment amount", "Payment status"); example.push("1400", "DUE"); }
    if (url.searchParams.get("format") !== "xlsx") return {
        contentType: "text/csv; charset=utf-8", fileName: "sample-register.csv",
        body: Buffer.from([headers, example].map(row => row.join(",")).join("\r\n") + "\r\n"),
    };
    const { utils, write } = await import("xlsx");
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, utils.aoa_to_sheet([headers, example]), "Import data");
    return { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        fileName: "sample-register.xlsx", body: write(workbook, { bookType: "xlsx", type: "buffer" }) };
}
