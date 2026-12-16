import { describe, expect, it, vi } from "vitest";
import { hasUnsavedDeskForm } from "@/lib/deskFormDraft";

function desk(...fields: unknown[]) {
    const querySelector = vi.fn((): Element | null => null);
    const querySelectorAll = vi.fn(() => fields);
    return { root: { querySelector, querySelectorAll } as unknown as ParentNode, querySelector, querySelectorAll };
}

describe("desk drafts before switching branches", () => {
    it("checks only editable mutation fields, so a GET filter or hidden record ID never blocks a switch", () => {
        const { root, querySelectorAll } = desk();
        expect(hasUnsavedDeskForm(null)).toBe(false);
        expect(hasUnsavedDeskForm(root)).toBe(false);
        expect(querySelectorAll).toHaveBeenCalledWith(
            "form[data-desk-mutation] :is(input:not([type=hidden]), textarea, select):not([data-workspace-filter], [data-workspace-filter] *)",
        );
    });

    it("protects a picker selection only while it remains on a mounted desk form", () => {
        const { root, querySelector } = desk();
        querySelector.mockReturnValueOnce({} as Element);
        expect(hasUnsavedDeskForm(root)).toBe(true);
        expect(querySelector).toHaveBeenCalledWith("form[data-desk-mutation] [data-desk-dirty]");
        expect(hasUnsavedDeskForm(root)).toBe(false);
    });

    it("keeps failed or partial edits protected and releases a saved, reset or manually restored form", () => {
        const amount = { value: "", defaultValue: "" };
        const date = { value: "2026-12-01", defaultValue: "2026-12-01" };
        const { root } = desk(amount, date);
        expect(hasUnsavedDeskForm(root)).toBe(false);
        amount.value = "250";
        expect(hasUnsavedDeskForm(root)).toBe(true);
        date.value = "2026-11-30";
        amount.value = amount.defaultValue;
        expect(hasUnsavedDeskForm(root)).toBe(true);
        date.value = date.defaultValue;
        expect(hasUnsavedDeskForm(root)).toBe(false);
    });

    it("compares controlled dates with the original day even when the browser default follows the value", () => {
        const day = { value: "2026-12-02", defaultValue: "2026-12-02", dataset: { deskInitial: "2026-12-01" } };
        const { root } = desk(day);
        expect(hasUnsavedDeskForm(root)).toBe(true);
        day.value = day.dataset.deskInitial;
        expect(hasUnsavedDeskForm(root)).toBe(false);
    });

    it("recognizes implicit and explicit default options as well as changed choices", () => {
        const first = { value: "rent", defaultSelected: false, disabled: false };
        const second = { value: "repairs", defaultSelected: false, disabled: false };
        const category = { options: [first, second], value: "rent", multiple: false };
        const { root } = desk(category);
        expect(hasUnsavedDeskForm(root)).toBe(false);
        category.value = "repairs";
        expect(hasUnsavedDeskForm(root)).toBe(true);
        second.defaultSelected = true;
        expect(hasUnsavedDeskForm(root)).toBe(false);
    });

    it("protects uncommitted checkbox and multiple-select choices", () => {
        const check = { type: "checkbox", checked: false, defaultChecked: false };
        const option = { defaultSelected: true, selected: true };
        const { root } = desk(check, { multiple: true, options: [option] });
        expect(hasUnsavedDeskForm(root)).toBe(false);
        check.checked = true;
        expect(hasUnsavedDeskForm(root)).toBe(true);
        check.checked = false;
        option.selected = false;
        expect(hasUnsavedDeskForm(root)).toBe(true);
    });
});
