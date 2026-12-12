import { createReviewStaff } from "../visual-consistency/operations-sample-data.mjs";
import type { Page } from "@playwright/test";
import type { StaffWithUser } from "@/lib/api/staff";

/** Only isolated presentation tests; these records never enter an application DB. */
export async function installStaffFixture(page: Page) {
    let rows = createReviewStaff() as StaffWithUser[];
    let invites: Array<{ id: string; role: string; token: string; inviteUrl: string; createdAt: string; expiresAt: string }> = [];
    const commands: Array<{ method: string; path: string; body: unknown }> = [];
    await page.route("**/api/branches/pilot/staff**", async route => {
        const url = new URL(route.request().url()); const method = route.request().method();
        const query = new URL(page.url()).searchParams; const body = method === "POST" || method === "PATCH" ? route.request().postDataJSON() : null;
        if (method !== "GET") commands.push({ method, path: url.pathname, body });
        if (query.get("state") === "error" && method === "GET" && !url.pathname.includes("invites")) return route.fulfill({ status: 503, json: { error: "Synthetic staff read failed" } });
        if (url.pathname.includes("staff-invites")) {
            if (method === "POST") { const invite = { id: "synthetic-invite", role: body.role, token: "SYNTHETIC-NOT-A-CREDENTIAL", inviteUrl: new URL("/invite/SYNTHETIC-NOT-A-CREDENTIAL", url.origin).href, createdAt: "2026-09-22T00:00:00Z", expiresAt: "2026-09-29T00:00:00Z" }; invites = [invite]; return route.fulfill({ json: invite }); }
            if (method === "DELETE") { invites = []; return route.fulfill({ json: { success: true } }); }
            return route.fulfill({ json: invites });
        }
        if (method === "PATCH") {
            rows = rows.map(row => row.id !== url.pathname.split("/").at(-1) ? row : { ...row, role: body.role ?? row.role,
                permissionOverrides: body.permissions ? Object.entries(body.permissions).flatMap(([action, allowed]) => typeof allowed === "boolean" ? [{ id: "synthetic-" + action, staffId: row.id, action: action.toUpperCase(), allowed, createdAt: new Date(), updatedAt: new Date() } as NonNullable<StaffWithUser["permissionOverrides"]>[number]] : []) : row.permissionOverrides });
            return route.fulfill({ json: rows.find(row => row.id === url.pathname.split("/").at(-1)) });
        }
        if (method === "DELETE") { rows = rows.filter(row => row.id !== url.pathname.split("/").at(-1)); return route.fulfill({ json: { success: true } }); }
        if (method === "POST") { const row = { ...rows[0], id: "synthetic-added", role: body.role, user: { id: "synthetic-added-user", name: "Added synthetic member", email: body.email } }; rows.push(row); return route.fulfill({ json: row }); }
        const items = query.get("state") === "empty" ? [] : rows;
        const paged = query.get("scenario") === "pagination";
        return route.fulfill({ json: { items: paged ? url.searchParams.has("cursor") ? items.slice(1) : items.slice(0, 1) : items, nextCursor: paged && !url.searchParams.has("cursor") ? "synthetic-next" : null, total: items.length } });
    });
    return commands;
}
