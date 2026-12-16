"use client";
import { notifyWorkspaceEdit } from "@/lib/workspaceNavigationGuard";
import { LocalizedError, useTranslation } from "@/components/settings/LocalizedText";

import { Check, ChevronDown, Search } from "lucide-react";
import {
    type FocusEventHandler,
    type KeyboardEvent,
    type ReactNode,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface AppSelectOption {
    value: string;
    label: string;
    description?: string;
    disabled?: boolean;
}

export interface AppSelectGroup {
    label: string;
    options: readonly AppSelectOption[];
    disabled?: boolean;
}

export type AppSelectItem = AppSelectOption | AppSelectGroup;

export interface AppSelectProps {
    value: string;
    options: readonly AppSelectItem[];
    onValueChange: (value: string) => void;
    id?: string;
    name?: string;
    label?: ReactNode;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    error?: string | null;
    errorId?: string;
    className?: string;
    containerClassName?: string;
    menuClassName?: string;
    labelClassName?: string;
    align?: "start" | "end";
    onBlur?: FocusEventHandler<HTMLButtonElement>;
    "aria-label"?: string;
    "aria-labelledby"?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean | "false" | "true" | "grammar" | "spelling";
}

type FlatOption = AppSelectOption & {
    group?: string;
    index: number;
};

function isGroup(item: AppSelectItem): item is AppSelectGroup {
    return "options" in item;
}

function mergeIds(...values: Array<string | undefined>) {
    const ids = values.flatMap(value => value?.split(/\s+/).filter(Boolean) ?? []);
    return ids.length > 0 ? [...new Set(ids)].join(" ") : undefined;
}

export function flattenAppSelectOptions(items: readonly AppSelectItem[]): FlatOption[] {
    const options: FlatOption[] = [];

    items.forEach(item => {
        if (isGroup(item)) {
            item.options.forEach(option => {
                options.push({
                    ...option,
                    disabled: item.disabled || option.disabled,
                    group: item.label,
                    index: options.length,
                });
            });
            return;
        }

        options.push({ ...item, index: options.length });
    });

    return options;
}

const FILTER_THRESHOLD = 10;

function revealActiveOption(list: HTMLDivElement) {
    // Scroll only the list. scrollIntoView also moves a surrounding editor or the page.
    const active = list.querySelector<HTMLElement>('[data-active="true"]');
    if (!active) return;
    const top = active.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < list.scrollTop || active.offsetHeight > list.clientHeight) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
}

function positionPopup(
    trigger: HTMLElement, popup: HTMLElement, list: HTMLElement, align: "start" | "end"
) {
    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const margin = 8;
    const gap = 6;
    const left = (viewport?.offsetLeft ?? 0) + margin;
    const top = (viewport?.offsetTop ?? 0) + margin;
    const width = Math.max(0, (viewport?.width ?? document.documentElement.clientWidth) - 2 * margin);
    const height = Math.max(0, (viewport?.height ?? window.innerHeight) - 2 * margin);
    const menuWidth = Math.min(width, Math.max(rect.width, 248));
    const anchor = align === "end" ? rect.right - menuWidth : rect.left;
    popup.style.width = `${menuWidth}px`;
    popup.style.left = `${Math.max(left, Math.min(anchor, left + width - menuWidth))}px`;

    // Reserve steady space while filtering, so typing doesn't move the search field.
    const desired = popup.hasAttribute("data-searchable") ? 360 : Math.min(360, list.scrollHeight + 2);
    const above = Math.min(height, rect.top - gap - top);
    const below = Math.min(height, top + height - rect.bottom - gap);
    const flip = below < desired && above > below;
    const space = flip ? above : below;
    const overlap = space < Math.min(156, desired);
    const menuHeight = Math.min(desired, overlap ? height : space);
    const y = overlap ? top : flip ? top + above - menuHeight : top + height - below;
    popup.style.top = `${y}px`;
    popup.style.height = `${menuHeight}px`;
}

export function AppSelect({
    value,
    options,
    onValueChange,
    id,
    name,
    label,
    placeholder,
    disabled = false,
    required = false,
    error,
    errorId,
    className,
    containerClassName,
    menuClassName,
    labelClassName,
    align = "start",
    onBlur,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
}: AppSelectProps) {
    const generatedId = useId().replace(/:/g, "");
    const controlId = id ?? `app-select-${generatedId}`;
    const labelId = label ? `${controlId}-label` : undefined;
    const menuId = `${controlId}-listbox`;
    const resolvedErrorId = errorId ?? (error ? `${controlId}-error` : undefined);
    const describedBy = mergeIds(ariaDescribedBy, error ? resolvedErrorId : undefined);
    const invalid = ariaInvalid ?? Boolean(error);

    const t = useTranslation();
    const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const [filter, setFilter] = useState("");
    const triggerRef = useRef<HTMLButtonElement>(null);
    const pendingSelection = useRef<string | null>(null);
    const popupRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const pointerHighlight = useRef(false);
    const typeahead = useRef({ query: "", time: 0 });

    const flatOptions = useMemo(() => flattenAppSelectOptions(options), [options]);
    const selectedOption = flatOptions.find(option => option.value === value);
    const searchable = flatOptions.length > FILTER_THRESHOLD;
    const query = searchable ? filter.trim().toLocaleLowerCase() : "";
    const visibleOptions = useMemo(() => query
        ? flatOptions.filter(option =>
            [option.label, option.description, option.group].some(text => text?.toLocaleLowerCase().includes(query)))
        : flatOptions, [flatOptions, query]);
    const enabledOptions = useMemo(() => visibleOptions.filter(option => !option.disabled), [visibleOptions]);
    const open = Boolean(portalHost) && !disabled;
    const firstEnabledIndex = enabledOptions[0]?.index ?? -1;
    const lastEnabledIndex = enabledOptions[enabledOptions.length - 1]?.index ?? -1;
    const activeIndex = enabledOptions.some(option => option.index === highlightedIndex)
        ? highlightedIndex : firstEnabledIndex;
    const activeDescendant = open && activeIndex >= 0 ? `${controlId}-option-${activeIndex}` : undefined;

    const close = useCallback((restoreFocus = false) => {
        setPortalHost(null);
        setFilter("");
        typeahead.current.query = "";
        if (restoreFocus) queueMicrotask(() => triggerRef.current?.focus({ preventScroll: true }));
    }, []);

    function openMenu(preferredIndex?: number) {
        if (disabled || !enabledOptions.length) return;
        const trigger = triggerRef.current;
        trigger?.focus({ preventScroll: true });
        setPortalHost(trigger?.closest<HTMLElement>("[data-dialog-overlay='true']") ?? document.body);
        pointerHighlight.current = false;
        setHighlightedIndex(preferredIndex ?? (selectedOption?.disabled ? undefined : selectedOption?.index) ?? firstEnabledIndex);
    }

    function selectOption(option: FlatOption) {
        if (disabled || option.disabled) return;
        if (option.value !== value) pendingSelection.current = option.value;
        onValueChange(option.value);
        close(true);
    }

    // The option is in a portal. Notify the owning form only after its
    // controlled value commits, never for a highlight or a cancelled search.
    useLayoutEffect(() => {
        const selected = pendingSelection.current;
        pendingSelection.current = null;
        if (selected === value && triggerRef.current) notifyWorkspaceEdit(triggerRef.current);
    }, [open, value]);

    useLayoutEffect(() => {
        const trigger = triggerRef.current;
        const popup = popupRef.current;
        const list = listRef.current;
        if (!open || !trigger || !popup || !list) return;

        const update = () => positionPopup(trigger, popup, list, align);
        const onScroll = (event: Event) => {
            if (event.target !== list) update();
        };
        update();
        const observer = new ResizeObserver(() => {
            update();
            revealActiveOption(list);
        });
        observer.observe(trigger);
        observer.observe(list);
        window.addEventListener("resize", update);
        window.addEventListener("scroll", onScroll, true);
        const viewport = window.visualViewport;
        viewport?.addEventListener("resize", update);
        viewport?.addEventListener("scroll", update);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", update);
            window.removeEventListener("scroll", onScroll, true);
            viewport?.removeEventListener("resize", update);
            viewport?.removeEventListener("scroll", update);
        };
    }, [align, open, options]);

    useEffect(() => {
        if (!open) return;
        const dismissOutside = (event: Event) => {
            const target = event.target as Node;
            if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return;
            close();
        };
        document.addEventListener("pointerdown", dismissOutside, true);
        document.addEventListener("focusin", dismissOutside, true);
        return () => {
            document.removeEventListener("pointerdown", dismissOutside, true);
            document.removeEventListener("focusin", dismissOutside, true);
        };
    }, [close, open]);

    useLayoutEffect(() => {
        if (open && listRef.current && !pointerHighlight.current) revealActiveOption(listRef.current);
    }, [activeIndex, open, query]);

    function handleTypeahead(key: string, now: number) {
        const prefix = now - typeahead.current.time < 700 ? typeahead.current.query : "";
        const char = key.toLocaleLowerCase();
        const next = prefix === char ? char : prefix + char;
        typeahead.current = { query: next, time: now };
        const current = open ? activeIndex : selectedOption?.index;
        const position = enabledOptions.findIndex(option => option.index === current);
        const start = Math.max(0, position + (next === char ? 1 : 0));
        for (let i = 0; i < enabledOptions.length; i++) {
            const option = enabledOptions[(start + i) % enabledOptions.length];
            if (option.label.toLocaleLowerCase().startsWith(next)) {
                if (open) setHighlightedIndex(option.index);
                else openMenu(option.index);
                return;
            }
        }
    }

    function handleKeyDown(event: KeyboardEvent<HTMLButtonElement | HTMLInputElement>) {
        if (disabled || event.nativeEvent.isComposing) return;
        const searching = event.currentTarget === searchRef.current;
        const key = event.key;
        pointerHighlight.current = false;
        if (key.length > 1) typeahead.current.query = "";

        if (key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        } else if (key === "Tab" && open) {
            if (!searching && searchRef.current && !event.shiftKey) {
                event.preventDefault();
                searchRef.current.focus({ preventScroll: true });
                return;
            }
            // Return to the field before the browser or dialog advances focus.
            if (searching) triggerRef.current?.focus({ preventScroll: true });
            if (searching && event.shiftKey) event.preventDefault();
            else close();
        } else if (key === "Enter" || (!searching && key === " ")) {
            event.preventDefault();
            if (!open) openMenu();
            else if (activeIndex >= 0) selectOption(flatOptions[activeIndex]);
        } else if (!searching && (key === "Home" || key === "End")) {
            event.preventDefault();
            const index = key === "Home" ? firstEnabledIndex : lastEnabledIndex;
            if (open) setHighlightedIndex(index);
            else openMenu(index);
        } else if (key === "ArrowDown" || key === "ArrowUp" || (open && (key === "PageDown" || key === "PageUp"))) {
            event.preventDefault();
            const direction = key.endsWith("Down") ? 1 : -1;
            if (!open) return openMenu(direction > 0 ? firstEnabledIndex : lastEnabledIndex);
            if (!enabledOptions.length) return;
            const index = enabledOptions.findIndex(option => option.index === activeIndex);
            const size = enabledOptions.length;
            const next = key.startsWith("Page")
                ? Math.min(size - 1, Math.max(0, index + direction * 7))
                : (index + direction + size) % size;
            setHighlightedIndex(enabledOptions[next].index);
        } else if (!searching && key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            handleTypeahead(key, event.timeStamp);
        }
    }

    function renderOption(option: FlatOption) {
        const selected = option.value === value;
        return (
            <button
                key={option.index}
                id={`${controlId}-option-${option.index}`}
                type="button"
                role="option"
                aria-selected={selected}
                aria-disabled={option.disabled || undefined}
                disabled={option.disabled}
                data-active={activeIndex === option.index}
                tabIndex={-1}
                onMouseDown={event => event.preventDefault()}
                onPointerMove={event => {
                    if (!option.disabled && event.pointerType === "mouse") {
                        pointerHighlight.current = true;
                        setHighlightedIndex(option.index);
                    }
                }}
                onClick={() => selectOption(option)}
                className="ui-choice-option"
            >
                <span className="min-w-0 flex-1">
                    <span className="ui-choice-label">{option.label}</span>
                    {option.description && <span className="ui-choice-description">{option.description}</span>}
                </span>
                {selected && <Check size={18} strokeWidth={2.5} aria-hidden="true" />}
            </button>
        );
    }

    // Preserve the original indices across groups, including after filtering.
    const sections = useMemo(() => {
        if (!open) return [];
        const visible = new Set(visibleOptions);
        let offset = 0;
        return options.map(item => {
            const group = isGroup(item) ? item : null;
            const end = offset + (group ? group.options.length : 1);
            const items = flatOptions.slice(offset, end).filter(option => visible.has(option));
            offset = end;
            return { group, items };
        });
    }, [flatOptions, open, options, visibleOptions]);

    const menu = open && portalHost ? createPortal(
        <div ref={popupRef} className="ui-choice-popup" data-searchable={searchable || undefined}>
            {searchable && (
                <label className="ui-choice-search" data-workspace-filter>
                    <Search size={17} aria-hidden="true" />
                    <input
                        ref={searchRef}
                        type="search"
                        autoComplete="off"
                        aria-label={t.owned("Search")}
                        aria-controls={menuId}
                        aria-activedescendant={activeDescendant}
                        placeholder={t.owned("Search")}
                        value={filter}
                        onKeyDown={handleKeyDown}
                        onChange={event => {
                            pointerHighlight.current = false;
                            setFilter(event.target.value);
                            setHighlightedIndex(-1);
                            if (listRef.current) listRef.current.scrollTop = 0;
                        }}
                    />
                </label>
            )}
            <div
                ref={listRef}
                id={menuId}
                role="listbox"
                aria-labelledby={ariaLabelledBy ?? labelId}
                aria-label={!ariaLabelledBy && !labelId ? ariaLabel : undefined}
                className={cn("ui-choice-list", menuClassName)}
            >
                {sections.map(({ group, items }) => {
                    if (!items.length) return null;
                    if (!group) return renderOption(items[0]);
                    return (
                        <div key={items[0].index} role="group" aria-label={group.label}>
                            <div className="ui-choice-group" aria-hidden="true">{group.label}</div>
                            {items.map(renderOption)}
                        </div>
                    );
                })}
            </div>
            {!visibleOptions.length && (
                <p role="status" className="ui-choice-empty">
                    {t.owned("No matches for “{query}”.", { query: filter.trim() })}
                </p>
            )}
        </div>,
        portalHost
    ) : null;

    return (
        <div className={cn("min-w-0", containerClassName)}>
            {label ? (
                <label
                    id={labelId}
                    htmlFor={controlId}
                    className={cn("mb-1.5 block text-sm font-medium text-[color:var(--ui-form-label)]", labelClassName)}
                >
                    {label}
                </label>
            ) : null}
            {name ? <input type="hidden" name={name} value={value} disabled={disabled} /> : null}
            <button
                ref={triggerRef}
                id={controlId}
                type="button"
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                aria-owns={open ? menuId : undefined}
                aria-activedescendant={activeDescendant}
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy ?? labelId}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                aria-required={required || undefined}
                disabled={disabled}
                onBlur={onBlur}
                onClick={() => open ? close(false) : openMenu()}
                onKeyDown={handleKeyDown}
                className={cn(
                    "ui-choice-trigger flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[var(--ui-radius-control)] border border-[color:var(--ui-form-input-border)] bg-[color:var(--ui-form-input-bg)] px-3 py-2 text-left text-sm text-[color:var(--ui-form-input-text)] outline-none transition-colors hover:border-[color:var(--ui-form-input-focus-border)] focus-visible:border-[color:var(--ui-form-input-focus-border)] focus-visible:ring-2 focus-visible:ring-[color:var(--ui-form-input-focus-ring)] disabled:cursor-not-allowed disabled:opacity-[var(--ui-control-disabled-opacity)]",
                    invalid && "border-[color:var(--ui-form-error-border)] focus-visible:border-[color:var(--ui-form-error-focus-border)]",
                    className
                )}
            >
                <span className={cn("ui-choice-value min-w-0 flex-1", !selectedOption && "text-[color:var(--ui-form-input-placeholder)]")}>
                    {selectedOption?.label ?? placeholder ?? t.owned("Select an option")}
                </span>
                <ChevronDown
                    size={17}
                    aria-hidden="true"
                    className={cn("shrink-0 text-[color:var(--ui-form-icon)] transition-transform", open && "rotate-180")}
                />
            </button>
            {error ? (
                <p id={resolvedErrorId} role="alert" className="mt-1 text-xs text-[color:var(--ui-form-error-text)]">
                    <LocalizedError error={error} />
                </p>
            ) : null}
            {menu}
        </div>
    );
}
