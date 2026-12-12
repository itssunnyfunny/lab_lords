import type { ReactElement, ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { TasksContent } from "@/components/dashboard-features/TasksContent";
import type { BranchAccess } from "@/types";

// As in dashboard-setup-pagination, exercise the component callbacks and real
// resource hook in Node. Render the editor after the list while it is open.
const hooks = vi.hoisted(() => ({
    cursor: 0,
    values: [] as unknown[],
    effects: [] as Array<() => void>,
    cleanups: new Map<number, () => void>(),
}));
vi.mock("react", async original => {
    const react = await original<typeof import("react")>();
    function memo<T>(create: () => T, deps: unknown[]) {
        const index = hooks.cursor++;
        const previous = hooks.values[index] as { value: T; deps: unknown[] } | undefined;
        if (previous && previous.deps.length === deps.length && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) {
            return previous.value;
        }
        const value = create();
        hooks.values[index] = { value, deps };
        return value;
    }
    function effect(run: () => void | (() => void), deps: unknown[]) {
        const index = hooks.cursor;
        memo(() => hooks.effects.push(() => {
            hooks.cleanups.get(index)?.();
            const cleanup = run();
            if (cleanup) hooks.cleanups.set(index, cleanup);
            else hooks.cleanups.delete(index);
        }), deps);
    }
    return {
        ...react,
        useState(initial: unknown) {
            const index = hooks.cursor++;
            if (!(index in hooks.values)) hooks.values[index] = typeof initial === "function" ? initial() : initial;
            return [hooks.values[index], (next: unknown) => {
                hooks.values[index] = typeof next === "function" ? next(hooks.values[index]) : next;
            }];
        },
        useRef: (current: unknown) => memo(() => ({ current }), []),
        useCallback: (callback: unknown, deps: unknown[]) => memo(() => callback, deps),
        useEffect: effect,
        useLayoutEffect: effect,
    };
});
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/settings/LocalizedText", () => ({
    useTranslation: () => Object.assign((value: string) => value, { owned: String, error: String }),
}));
vi.mock("@/components/settings/UserPreferencesApplier", () => ({ useUserPreferences: () => ({ formatDateTime: String }) }));
vi.mock("@/lib/branchCapabilities", () => ({ getBranchCapabilityDecision: () => ({ allowed: true }) }));

type Element = ReactElement<{
    children?: ReactNode; actions?: ReactNode; toolbar?: ReactNode; footer?: ReactNode;
    id?: string; label?: string; busy?: boolean; disabled?: boolean; data?: unknown[];
    onClick?: () => void; onChange?: (event: { target: { value: string } }) => void;
}>;
function nodes(value: ReactNode): Element[] {
    if (Array.isArray(value)) return value.flatMap(nodes);
    if (!value || typeof value !== "object" || !("props" in value)) return [];
    const element = value as Element;
    const { children, actions, toolbar, footer } = element.props;
    return [element, ...[children, actions, toolbar, footer].flatMap(nodes)];
}
function render() {
    hooks.cursor = 0;
    const page = TasksContent({ branchId: "branch", access: {} as BranchAccess });
    const editor = page.props.overlays as ReactElement<Record<string, unknown>> | null;
    const elements = nodes(page);
    if (editor) {
        const renderEditor = editor.type as (props: Record<string, unknown>) => ReactElement;
        elements.push(...nodes(renderEditor(editor.props)));
    }
    hooks.effects.splice(0).forEach(run => run());
    return elements;
}

afterEach(() => {
    hooks.cleanups.forEach(cleanup => cleanup());
    hooks.cleanups.clear();
    hooks.values = [];
    hooks.effects = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it("reloads the current task search when a save started during debounce finishes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    const saved = { id: "new-task", title: "Review roster" };
    let finishSave!: (response: Response) => void;
    const pendingSave = new Promise<Response>(resolve => { finishSave = resolve; });
    const searches: string[] = [];
    let savedOnServer = false;
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith("/notifications")) return Response.json({ items: [] });
        if (init.method === "POST") return pendingSave;
        const search = new URL(url, "http://localhost").searchParams.get("search")!;
        searches.push(search);
        return Response.json({ items: savedOnServer ? [saved] : [], assignees: [], nextCursor: null });
    });
    vi.stubGlobal("fetch", fetch);

    const button = (text: string) => render().find(node => node.props.children === text)!.props;
    function fill(id: string, value: string) {
        const field = render().find(node => node.props.id === id)!;
        const input = field.props.children as Element;
        input.props.onChange!({ target: { value } });
    }

    render();
    await vi.advanceTimersByTimeAsync(0);
    fill("task-search", "Review");
    button("Add task").onClick!();
    fill("task-title", saved.title);
    button("Save task").onClick!();
    expect(searches).toEqual([""]);
    expect(fetch.mock.calls.some(([, init]) => init.method === "POST")).toBe(true);

    await vi.advanceTimersByTimeAsync(250);
    render();
    await vi.advanceTimersByTimeAsync(0);
    expect(button("Refresh").disabled).toBe(false);
    expect(searches).toEqual(["", "Review"]);

    savedOnServer = true;
    finishSave(Response.json(saved));
    await vi.advanceTimersByTimeAsync(0);
    render();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetch.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
    expect(button("Refresh").disabled).toBe(false);
    expect(searches.at(-1)).toBe("Review");
    expect(render().find(node => node.props.data)?.props.data).toEqual([saved]);
});
