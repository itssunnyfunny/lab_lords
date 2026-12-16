import { expect, test } from "@playwright/test";
import { canLeaveBranch } from "./workspace-drafts";

test.beforeEach(async ({ context }) => {
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await context.route("**/main.tsx*", route => route.fulfill({
        contentType: "text/javascript", body: 'import "/waiting-list-retry.tsx";',
    }));
});

test("looking up an applicant is temporary and switching modes preserves typed details", async ({ context, page }) => {
    await context.route("**/api/branches/pilot/students?*", route => route.fulfill({ json: {
        items: [{ id: "test", name: "Asha Verma", phone: "9000000011" }],
    } }));
    await page.goto("/branch/pilot/desk/waiting-list?applicant=1");
    const open = page.getByRole("button", { name: "Join waiting list" });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Join waiting list" });
    const registered = dialog.getByRole("radio", { name: "Registered student" });
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await registered.check();
    await dialog.getByRole("searchbox").fill("Verma");
    await expect(dialog.getByRole("combobox")).toBeVisible();
    await cancel.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);

    await open.click();
    const name = dialog.getByRole("textbox", { name: "Student name" });
    await name.fill("Draft applicant");
    await registered.check();
    await cancel.click();
    await page.getByRole("alertdialog", { name: "Discard changes?" }).getByRole("button", { name: "Cancel" }).click();
    await dialog.getByRole("radio", { name: "New applicant" }).check();
    await expect(name).toHaveValue("Draft applicant");
    await name.clear();
    await cancel.click();
    await expect(dialog).toBeHidden();
});

test("registered applicants without a mobile number get a recovery path before joining", async ({ context, page }) => {
    const joins: Record<string, string>[] = [];
    await context.exposeFunction("joinWaitingList", (input: Record<string, string>) => {
        joins.push(input);
        return { ok: true, message: "Added to the waiting list" };
    });
    await context.route("**/api/branches/pilot/students?*", route => {
        const items = [{ id: "no-phone", name: "Nisha Verma", phone: null as string | null }];
        if (new URL(route.request().url()).searchParams.get("q") === "Verma") {
            items.push({ id: "phone", name: "Asha Verma", phone: "9000000011" });
        }
        return route.fulfill({ json: { items } });
    });
    await page.goto("/branch/pilot/desk/waiting-list?applicant=1&workspace=1&plan=STANDARD&legacy=1&lang=en&mode=after");
    await page.getByRole("button", { name: "Join waiting list" }).click();
    const dialog = page.getByRole("dialog", { name: "Join waiting list" });
    await dialog.getByRole("radio", { name: "Registered student" }).check();
    const search = dialog.getByRole("searchbox");
    await search.fill("Nisha");
    await expect(dialog.getByText("Add a mobile number in Students, then search again.")).toBeVisible();
    await expect(dialog.getByRole("combobox")).toHaveCount(0);
    const join = dialog.getByRole("button", { name: "Join waiting list" });
    await join.click();
    await expect(search).toBeFocused();
    expect(joins).toEqual([]);
    await search.fill("Verma");
    await dialog.getByRole("combobox").click();
    await expect(page.getByRole("option", { name: /Nisha Verma.*No mobile number/ })).toBeDisabled();
    await page.getByRole("option", { name: /Asha Verma/ }).click();
    await dialog.getByRole("radio", { name: "New applicant" }).check();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("alertdialog", { name: "Discard changes?" }).getByRole("button", { name: "Cancel" }).click();
    await dialog.getByRole("radio", { name: "Registered student" }).check();
    await join.click();
    await expect(dialog).toBeHidden();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(joins).toEqual([{ applicantType: "member", name: "Asha Verma", phone: "9000000011" }]);
});

test("a conflicting waiting-list confirmation stays open for refresh without claiming success", async ({ context, page }, info) => {
    const calls: [number, string][] = [];
    await context.exposeFunction("confirmWaitingSeat", (version: number, seatId: string) => {
        calls.push([version, seatId]);
        return calls.length === 1
            ? { ok: true, message: "Saved." }
            : { ok: false, message: "The waiting list changed. Refresh before continuing." };
    });
    await context.route("**/api/branches/pilot/shifts/morning/seat-map", route => route.fulfill({ json: {
        shiftId: "morning", shiftName: "Morning", totalSeats: 2, availableCount: 2, occupiedCount: 0,
        seats: ["A", "B"].map(label => ({ label, seatId: "seat-" + label, occupied: false, occupiedBy: null })),
    } }));

    const other = await context.newPage();
    for (const [tab, label] of [[page, "A"], [other, "B"]] as const) {
        await tab.goto("/branch/pilot/desk/waiting-list");
        await tab.getByRole("button", { name: "Confirm a seat" }).click();
        await tab.getByRole("dialog").getByRole("button", { name: label, exact: true }).click();
    }
    await page.getByRole("button", { name: "Assign seat" }).click();
    await expect(page.getByText("Seat assigned", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();

    const dialog = other.getByRole("dialog");
    await dialog.getByRole("button", { name: "Assign seat" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("The waiting list changed. Refresh before continuing.");
    await expect(dialog.getByRole("button", { name: "Assign seat" })).toHaveCount(0);
    await expect(other.getByText("Seat assigned", { exact: true })).toHaveCount(0);
    await other.screenshot({ path: info.outputPath("waiting-list-conflict.png"), animations: "disabled" });
    const refreshed = other.evaluate(() => new Promise<void>(resolve => {
        window.addEventListener("pilot:navigation", () => resolve(), { once: true });
    }));
    await dialog.getByRole("button", { name: "Refresh" }).click();
    await refreshed;
    await expect(dialog).toBeHidden();
    await expect(other.getByRole("button", { name: "Confirm a seat" })).toBeFocused();
    expect(calls).toEqual([[2, "seat-A"], [2, "seat-B"]]);
});

test("a waiting-list map excludes seats under repair and retains the chosen seat across filtering", async ({ context, page }, info) => {
    let confirmations = 0;
    await context.exposeFunction("confirmWaitingSeat", () => {
        confirmations++;
        return { ok: true, message: "Saved." };
    });
    const seats = Array.from({ length: 18 }, (_, i) => ({
        label: "A" + (i + 1), seatId: "seat-" + i, occupied: false, occupiedBy: null,
        repairReason: i === 0 ? "Broken chair" : null,
    }));
    await context.route("**/api/branches/pilot/shifts/morning/seat-map", route => route.fulfill({ json: {
        shiftId: "morning", shiftName: "Morning", totalSeats: seats.length, availableCount: seats.length - 1,
        occupiedCount: 0, seats,
    } }));
    await page.goto("/branch/pilot/desk/waiting-list?workspace=1&plan=STANDARD&legacy=1&lang=en&mode=after");
    const trigger = page.getByRole("button", { name: "Confirm a seat" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    const repair = dialog.getByRole("button", { name: "A1, Under repair" });
    await expect(repair).toBeDisabled();
    const assign = dialog.getByRole("button", { name: "Assign seat" });
    await expect(assign).toBeDisabled();
    await dialog.getByRole("button", { name: "Available only" }).click();
    await expect(repair).toHaveCount(0);
    await dialog.getByRole("searchbox").fill("A17");
    expect(await canLeaveBranch(page)).toBe(true);
    await dialog.getByRole("searchbox").clear();
    const target = dialog.getByRole("button", { name: "A2", exact: true });
    await target.click();
    await expect(target).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("searchbox").fill("A17");
    await expect(target).toHaveCount(0);
    expect(await canLeaveBranch(page)).toBe(false);
    await page.getByRole("alertdialog", { name: "Unsaved changes" }).getByRole("button", { name: "Cancel" }).click();
    await expect(dialog.getByText("Seat A2 · Selected")).toBeVisible();
    await expect(assign).toBeEnabled();
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("waiting-seat-selection.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(trigger).toBeFocused();
    expect(await canLeaveBranch(page)).toBe(true);
    expect(confirmations).toBe(0);
});

test("branch switching protects an unsaved repair reason until it is cleared", async ({ page }) => {
    await page.goto("/branch/pilot/desk/seat-repairs?workspace=1&plan=STANDARD&legacy=1&lang=en&mode=after");
    await page.getByRole("button", { name: "Mark under repair", exact: true }).click();
    const reason = page.getByRole("textbox", { name: "Repair reason" });
    await expect(reason).toBeVisible();
    expect(await canLeaveBranch(page)).toBe(true);
    await reason.fill("Loose socket");
    expect(await canLeaveBranch(page)).toBe(false);
    await page.getByRole("alertdialog", { name: "Unsaved changes" }).getByRole("button", { name: "Cancel" }).click();
    await expect(reason).toHaveValue("Loose socket");
    await reason.clear();
    expect(await canLeaveBranch(page)).toBe(true);
});
