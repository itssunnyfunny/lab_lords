import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AddStudentDialog } from "@/app/branch/[branchId]/students/AddStudentDialog";
import { SeatPicker, type ShiftCapacity } from "@/components/allocations/SeatPicker";
import { students } from "@/lib/api/students";

const hooks = vi.hoisted(() => ({
    current: { cursor: 0, values: [] as unknown[], effects: [] as Array<() => void>, collectEffects: false },
}));
vi.mock("react", async original => ({
    ...await original<typeof import("react")>(),
    useState: (initial: unknown) => {
        const state = hooks.current;
        const index = state.cursor++;
        if (!(index in state.values)) state.values[index] = initial;
        return [state.values[index], (value: unknown) => {
            state.values[index] = typeof value === "function" ? value(state.values[index]) : value;
        }];
    },
    useEffect: (effect: () => void) => {
        if (hooks.current.collectEffects) hooks.current.effects.push(effect);
    },
    useRef: (initial: unknown) => {
        const state = hooks.current; const index = state.cursor++;
        if (!(index in state.values)) state.values[index] = { current: initial };
        return state.values[index];
    },
}));
vi.mock("@/components/settings/LocalizedText", () => ({
    useTranslation: () => Object.assign((value: string) => value, { owned: (value: string) => value, error: (value: string) => value }),
    LocalizedError: () => null,
}));
vi.mock("@/components/ui/InlineFieldError", async original => ({
    ...await original<typeof import("@/components/ui/InlineFieldError")>(),
    useInlineFieldErrors: () => ({ markTouched: vi.fn(), markSubmitted: vi.fn(), resetFieldErrors: vi.fn(), visibleError: () => undefined }),
}));
vi.mock("@/lib/api/students", () => ({ students: { create: vi.fn() } }));

type Element = ReactElement<{ children?: ReactNode; type?: string; disabled?: boolean; onChange?: (event: { target: { checked: boolean } }) => void }>;
function elements(node: ReactNode): Element[] {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(elements);
    const element = node as Element;
    return [element, ...elements(element.props?.children)];
}
const bundle = {
    type: "MULTISHIFT", shiftId: "full_day", componentShiftIds: ["morning", "evening"],
} as ShiftCapacity;
const morning = { type: "PRIMARY", shiftId: "morning" } as ShiftCapacity;

function admission() {
    const state = { cursor: 0, values: [] as unknown[], effects: [] as Array<() => void>, collectEffects: false };
    const render = () => {
        hooks.current = state;
        state.cursor = 0;
        return elements(AddStudentDialog({
            isOpen: true, branchId: "branch_1", onClose: vi.fn(), onSuccess: vi.fn(),
            allocationDecision: { allowed: true, blocker: null, reason: null, recoveryHref: null },
        }));
    };
    const checkbox = render().find(element => element.type === "input" && element.props.type === "checkbox");
    if (!checkbox?.props.onChange) throw new Error("Missing optional allocation control");
    checkbox.props.onChange({ target: { checked: true } });
    return () => {
        const picker = render().find(element => element.type === SeatPicker);
        if (!picker) throw new Error("Missing admission seat picker");
        return (picker as ReactElement<ComponentProps<typeof SeatPicker>>).props;
    };
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
    vi.mocked(students.create).mockReset();
    fetchMock = vi.fn(async (url: string) => ({ ok: true, json: async () => url.endsWith("/capacity") ? [] : {
        shiftId: "full_day", shiftName: "Full day", isReserved: false, totalSeats: 3,
        occupiedCount: 1, availableCount: 1,
        seats: [
            { seatId: "blocked", label: "A1", occupied: true, occupiedBy: "Existing student" },
            { seatId: "free", label: "A2", occupied: false, occupiedBy: null },
            { seatId: "repair", label: "A3", occupied: false, occupiedBy: null, repairReason: "Broken socket" },
        ],
    } }));
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("admission bundle seat availability", () => {
    it("reuses the saved student after allocation failure and freezes its saved shift/fee choice", async () => {
        const state = { cursor: 0, values: [] as unknown[], effects: [] as Array<() => void>, collectEffects: false };
        type FormElement = ReactElement<{ id?: string; type?: string; children?: ReactNode;
            onChange?: (event: { target: { value: string; checked: boolean } }) => void;
            onSubmit?: (event: { preventDefault: () => void }) => Promise<void> }>;
        const render = () => { hooks.current = state; state.cursor = 0; return elements(AddStudentDialog({
            isOpen: true, branchId: "branch_1", onClose: vi.fn(), onSuccess: vi.fn(),
            allocationDecision: { allowed: true, blocker: null, reason: null, recoveryHref: null },
        })) as FormElement[]; };
        const field = (id: string, value: string) => render().find(row => row.props.id === id)!.props.onChange!({ target: { value, checked: false } });
        field("add-student-name", "Saved admission"); field("add-student-phone", "9876543210");
        field("add-student-monthly-fee", "-1"); // A linked price replaces this invalid manual draft.
        const allocationCheckbox = render().find(row => row.type === "input" && row.props.type === "checkbox")!;
        allocationCheckbox.props.onChange!({ target: { checked: true, value: "" } });
        const picker = () => render().find(row => row.type === SeatPicker) as ReactElement<ComponentProps<typeof SeatPicker>>;
        picker().props.onToggleShift(bundle); picker().props.onSelectSeat("first-seat");
        const linkCheckbox = render().filter(row => row.type === "input" && row.props.type === "checkbox").at(-1)!;
        linkCheckbox.props.onChange!({ target: { checked: true, value: "" } });
        vi.mocked(students.create).mockResolvedValue({ id: "saved_student", name: "Saved admission" } as Awaited<ReturnType<typeof students.create>>);
        fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ error: "Seat was just occupied" }) })
            .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
        const submit = () => render().find(row => row.props.id === "add-student-form")!.props.onSubmit!({ preventDefault: vi.fn() });
        const saving = submit();
        expect(render().find(row => row.props.id === "add-student-allocation")!.props).toMatchObject({ disabled: true });
        allocationCheckbox.props.onChange!({ target: { checked: false, value: "" } });
        await saving;
        expect(picker().props.shiftsLocked).toBe(true);
        allocationCheckbox.props.onChange!({ target: { checked: false, value: "" } });
        expect(render().find(row => row.props.id === "add-student-monthly-fee")!.props).toMatchObject({
            disabled: true, value: "", placeholder: "Linked to shift price",
        });
        allocationCheckbox.props.onChange!({ target: { checked: true, value: "" } });
        picker().props.onToggleShift(morning);
        expect(picker().props.selectedMultiShiftId).toBe("full_day");
        picker().props.onSelectSeat("second-seat"); await submit();
        expect(students.create).toHaveBeenCalledOnce();
        expect(students.create).toHaveBeenCalledWith("branch_1", expect.objectContaining({ feeLinkedMultiShiftId: "full_day", feeLinkedShiftId: null }));
        expect(vi.mocked(students.create).mock.calls[0][1]).not.toHaveProperty("monthlyFee");
        expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ studentId: "saved_student", seatId: "second-seat", multiShiftId: "full_day", shiftIds: ["morning", "evening"] });
    });
    it("passes the selected bundle and disables both occupied and unoccupied seats under repair", async () => {
        const selected = admission();
        selected().onToggleShift(bundle);
        const props = selected();
        expect(props.selectedShiftIds).toEqual(["morning", "evening"]);

        // Run the actual picker effects with its own hook state; all HTTP is
        // intercepted. The form and picker therefore share the real prop contract.
        const state = { cursor: 0, values: [] as unknown[], effects: [] as Array<() => void>, collectEffects: true };
        const renderPicker = () => {
            hooks.current = state;
            state.cursor = 0;
            // Render the nested, filterable seat grid too. A shallow walk of
            // the picker only sees the grid component, not the actual buttons.
            return renderToStaticMarkup(SeatPicker(props));
        };
        renderPicker();
        state.collectEffects = false;
        state.effects.forEach(effect => effect());
        expect(fetchMock).toHaveBeenCalledWith("/api/branches/branch_1/shifts/morning/seat-map?multiShiftId=full_day");
        expect(props.selectedMultiShiftId).toBe("full_day");

        await vi.waitFor(() => {
            const seats = renderPicker().match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
            expect(seats).toHaveLength(3);
            expect(seats[0]).toContain(">A1</span>");
            expect(seats[1]).toContain(">A2</span>");
            expect(seats[2]).toContain(">A3</span>");
            expect(seats.map(seat => /\sdisabled=/.test(seat))).toEqual([true, false, true]);
        });
    });

    it("clears the selected seat and bundle context when the bundle is toggled off", () => {
        const selected = admission();
        selected().onToggleShift(bundle);
        selected().onSelectSeat("free");
        selected().onToggleShift(bundle);
        expect(selected()).toMatchObject({ selectedShiftIds: [], selectedMultiShiftId: null, selectedSeatId: null });
    });

    it("clears bundle context and the previous seat when switching to primary shifts", () => {
        const selected = admission();
        selected().onToggleShift(bundle);
        selected().onSelectSeat("free");
        selected().onToggleShift(morning);
        expect(selected()).toMatchObject({ selectedShiftIds: ["evening"], selectedMultiShiftId: null, selectedSeatId: null });
    });
});
