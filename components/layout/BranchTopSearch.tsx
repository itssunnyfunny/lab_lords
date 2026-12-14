"use client";
import { LocalizedError } from "@/components/settings/LocalizedText";
import { useTranslation } from "@/components/settings/LocalizedText";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { canNavigateWorkspace } from "@/lib/workspaceNavigationGuard";
import {
    AlertCircle,
    ArrowRight,
    CalendarCheck,
    Command,
    CreditCard,
    Grid,
    Search,
    UserCircle,
    Users,
} from "lucide-react";
import { useBranchAccess } from "@/hooks/useBranchAccess";
import { branchSearch } from "@/lib/api/branchSearch";
import type { TopSearchGroup, TopSearchResult, TopSearchResultType } from "@/lib/topSearch";
import { cn } from "@/lib/utils";
import { formWarningBannerClass } from "@/components/ui/formSurface";
import { Dialog, SkeletonBlock } from "@/components/ui";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
    chromeEmptyStateClass,
    chromeInputClass,
    chromeInputIconClass,
    chromeInputShellClass,
    chromeIconButtonClass,
    chromeListIconClass,
    chromeListItemActiveClass,
    chromeListItemClass,
    chromePopoverClass,
    chromePopoverScrollClass,
    chromeSubtleTextClass,
} from "@/components/ui/chromeSurface";

const TYPE_ICONS: Record<TopSearchResultType, typeof Command> = {
    action: Command,
    student: Users,
    payment: CreditCard,
    seat: Grid,
    shift: CalendarCheck,
    staff: UserCircle,
};

function getBranchId(pathname: string | null) {
    const segments = pathname?.split("/").filter(Boolean) ?? [];
    if (segments[0] !== "branch" || !segments[1]) return undefined;
    return segments[1];
}

function DisabledSearch() {
    const t = useTranslation();
    return (
        <div className={cn(chromeInputShellClass, "opacity-70")}>
            <Search className={chromeInputIconClass} size={16} />
            <input
                type="text"
                disabled
                aria-label={t("Branch search unavailable")}
                placeholder={t("Open a branch to search")}
                className={chromeInputClass}
            />
        </div>
    );
}

function SearchPopoverSkeleton() {
    const t = useTranslation();
    return (
        <div role="status" aria-live="polite" className="space-y-2 px-3 py-3">
            <span className="sr-only">{t("Searching this branch")}</span>
            {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex items-center gap-3 rounded-[var(--ui-radius-control)] px-1 py-2">
                    <SkeletonBlock className="h-8 w-8" />
                    <div className="min-w-0 flex-1 space-y-2">
                        <SkeletonBlock className="h-4 w-36 max-w-full" />
                        <SkeletonBlock className="h-3 w-48 max-w-full" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export function BranchTopSearch() {
    const t = useTranslation();
    const pathname = usePathname();
    const router = useRouter();
    const branchId = getBranchId(pathname);
    const { access, loading: accessLoading, error: accessError } = useBranchAccess(branchId);
    const rootRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const loadSeq = useRef(0);
    const listboxId = `branch-search-${useId().replace(/:/g, "")}`;
    const mobileListboxId = `${listboxId}-mobile`;
    const compactLayout = useMediaQuery("(max-width: 1023px)", true);
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [groups, setGroups] = useState<TopSearchGroup[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(-1);

    useEffect(() => {
        const shortcut = (event: globalThis.KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || !access || accessLoading) return;
            event.preventDefault();
            if (compactLayout) setMobileOpen(true);
            else { setOpen(true); inputRef.current?.focus(); }
        };
        document.addEventListener("keydown", shortcut);
        return () => document.removeEventListener("keydown", shortcut);
    }, [access, accessLoading, compactLayout]);

    const indexedGroups = useMemo(() => {
        let index = 0;
        return groups.map(group => ({
            ...group,
            results: group.results.map(result => ({ result, index: index++ })),
        }));
    }, [groups]);
    const flatResults = useMemo(
        () => indexedGroups.flatMap(group => group.results.map(item => item.result)),
        [indexedGroups]
    );

    const optionId = useCallback((result: TopSearchResult, ownerId = listboxId) => (
        `${ownerId}-${result.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`
    ), [listboxId]);

    // Invalidate the old selection immediately, including during the debounce.
    const updateQuery = useCallback((value: string, searching = true) => {
        loadSeq.current += 1;
        setQuery(value);
        setLoading(searching);
        setGroups([]);
        setLoadError(null);
        setSelectedIndex(-1);
    }, []);

    useEffect(() => {
        updateQuery("", false);
        setOpen(false);
        setMobileOpen(false);
    }, [branchId, updateQuery]);

    useEffect(() => {
        if ((!open && !mobileOpen) || !branchId || !access) return;

        const seq = ++loadSeq.current;
        const timer = window.setTimeout(() => {
            setLoading(true);
            setLoadError(null);
            branchSearch.search(branchId, query)
                .then(results => {
                    if (seq !== loadSeq.current) return;
                    setGroups(results);
                })
                .catch(error => {
                    if (seq !== loadSeq.current) return;
                    setGroups([]);
                    setLoadError(error instanceof Error ? error.message : "Search is temporarily unavailable.");
                })
                .finally(() => {
                    if (seq === loadSeq.current) setLoading(false);
                });
        }, query.trim() ? 200 : 0);

        return () => window.clearTimeout(timer);
    }, [access, branchId, mobileOpen, open, query]);

    useEffect(() => {
        if (!open) return;
        const handleMouseDown = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", handleMouseDown);
        return () => document.removeEventListener("mousedown", handleMouseDown);
    }, [open]);

    useEffect(() => {
        setSelectedIndex(current => {
            if ((!open && !mobileOpen) || flatResults.length === 0) return -1;
            return current >= 0 && current < flatResults.length ? current : 0;
        });
    }, [flatResults.length, mobileOpen, open]);

    const executeResult = useCallback((result: TopSearchResult) => {
        const navigate = () => {
            setOpen(false);
            setMobileOpen(false);
            updateQuery("", false);
            router.push(result.href);
        };
        if (canNavigateWorkspace(navigate)) navigate();
    }, [router, updateQuery]);

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Escape") {
            // A search input also clears itself on Escape. Own the reset so a
            // later native input event cannot reopen search or replace a new query.
            event.preventDefault();
            updateQuery("", false);
            setOpen(false);
            setMobileOpen(false);
            return;
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            // The mobile dialog already owns this search. Opening the desktop
            // popover here starts another request and replaces keyboard results.
            if (!compactLayout) setOpen(true);
            setSelectedIndex(current => {
                if (flatResults.length === 0) return -1;
                if (event.key === "ArrowDown") {
                    return current < 0 ? 0 : (current + 1) % flatResults.length;
                }
                return current <= 0 ? flatResults.length - 1 : current - 1;
            });
            return;
        }
        if (event.key === "Enter" && !loading && selectedIndex >= 0) {
            const selected = flatResults[selectedIndex];
            if (selected) {
                event.preventDefault();
                executeResult(selected);
            }
        }
    };

    if (!branchId) return <DisabledSearch />;

    const disabled = accessLoading || Boolean(accessError) || !access;
    const placeholder = accessLoading
        ? "Checking branch access..."
        : accessError
            ? "Search unavailable"
            : "Search students, payments, seats, etc...";
    const hasResults = flatResults.length > 0;
    const trimmedQuery = query.trim();
    const resultStatus = loading ? t("Searching") : flatResults.length === 1
        ? t("1 search result available") : t("{count} search results available", { count: flatResults.length });
    const emptyMessage = trimmedQuery.length === 1 ? t("Type one more character to search branch records.")
        : trimmedQuery ? t("No matches for “{query}”.", { query: trimmedQuery })
        : t("No searchable actions are available for this branch.");

    const mobileResults = (
        <div
            id={mobileListboxId}
            role="listbox"
            aria-label={t("Branch search results")}
            className={chromePopoverScrollClass}
        >
            {loading && <SearchPopoverSkeleton />}
            {loadError && (
                <div role="alert" className={cn("mx-2 mb-2 flex items-start gap-2 px-3 py-2 text-xs leading-5", formWarningBannerClass)}>
                    <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
                    <span><LocalizedError error={loadError} /></span>
                </div>
            )}
            {!loading && indexedGroups.map(group => {
                const groupLabelId = `${mobileListboxId}-${group.id}-label`;
                return (
                    <div key={group.id} role="group" aria-labelledby={groupLabelId} className="py-1">
                        <div id={groupLabelId} className={cn("px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider", chromeSubtleTextClass)}>
                            {t.owned(group.label)}
                        </div>
                        <div className="space-y-0.5 px-1.5">
                            {group.results.map(({ result, index }) => {
                                const Icon = TYPE_ICONS[result.type];
                                const selected = index === selectedIndex;
                                return (
                                    <button
                                        id={optionId(result, mobileListboxId)}
                                        key={result.id}
                                        type="button"
                                        role="option"
                                        aria-selected={selected}
                                        onPointerMove={event => { if (event.pointerType === "mouse") setSelectedIndex(index); }}
                                        onClick={() => executeResult(result)}
                                        className={cn(chromeListItemClass, "min-h-11", selected && chromeListItemActiveClass)}
                                    >
                                        <span className={cn(
                                            chromeListIconClass,
                                            result.type === "action"
                                                ? "border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)] text-[color:var(--ui-badge-cyan-text)]"
                                                : ""
                                        )}>
                                            <Icon size={15} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold">{result.type === "action" ? t.owned(result.title) : result.title}</span>
                                            <span className={cn("block truncate text-xs", chromeSubtleTextClass)}>{result.type === "action" ? t.owned(result.subtitle) : result.subtitle}</span>
                                        </span>
                                        <ArrowRight size={14} className={cn(
                                            "flex-shrink-0 transition-opacity",
                                            selected ? "text-[color:var(--ui-form-accent)] opacity-100" : "text-[color:var(--text-muted)] opacity-0"
                                        )} />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
            {!loading && !loadError && !hasResults && (
                <div className={chromeEmptyStateClass}>
                    {emptyMessage}
                </div>
            )}
            {!loading && !trimmedQuery && hasResults && (
                <div className={cn("border-t border-[color:var(--ui-panel-header-border)] px-4 py-2 text-xs", chromeSubtleTextClass)}>
                    {t("Type at least two characters to search records.")}</div>
            )}
        </div>
    );

    return (
        <div ref={rootRef} className="reference-search min-w-0 lg:flex-1 lg:max-w-[425px]">
            <button
                type="button"
                onClick={() => {
                    setOpen(false);
                    setMobileOpen(true);
                }}
                disabled={disabled}
                className={cn("lg:hidden", chromeIconButtonClass)}
                aria-label={t("Search current branch")}
                aria-haspopup="dialog"
                aria-expanded={mobileOpen && compactLayout}
            >
                <Search size={18} aria-hidden="true" />
            </button>

            <div className={cn(chromeInputShellClass, "hidden lg:block")}>
            <div className="relative group">
                <Search
                    className={cn(chromeInputIconClass, disabled && "group-focus-within:text-[color:var(--ui-form-icon)]")}
                    size={16}
                />
                <input
                    ref={inputRef}
                    role="combobox"
                    type="search"
                    value={query}
                    disabled={disabled}
                    placeholder={t.owned(placeholder)}
                    onFocus={() => setOpen(true)}
                    onChange={event => {
                        updateQuery(event.target.value);
                        setOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    aria-label={t("Search current branch")}
                    aria-autocomplete="list"
                    aria-haspopup="listbox"
                    aria-expanded={open && !disabled}
                    aria-controls={listboxId}
                    aria-activedescendant={selectedIndex >= 0 && flatResults[selectedIndex]
                        ? optionId(flatResults[selectedIndex])
                        : undefined}
                    className={cn(chromeInputClass, "pr-12", disabled && "cursor-not-allowed opacity-70")}
                />
                <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-[color:var(--ui-panel-border)] px-1.5 py-0.5 text-[10px] text-[color:var(--text-muted)]">⌘ K</kbd>
                <span className="sr-only" role="status" aria-live="polite">
                    {resultStatus}
                </span>
            </div>

            {open && !disabled && (
                <div className={cn(chromePopoverClass, "absolute left-0 right-0 top-12")}>
                    <div
                        id={listboxId}
                        role="listbox"
                        aria-label={t("Branch search results")}
                        className={chromePopoverScrollClass}
                    >
                        {loading && <SearchPopoverSkeleton />}
                        {loadError && (
                            <div role="alert" className={cn("mx-2 mb-2 flex items-start gap-2 px-3 py-2 text-xs leading-5", formWarningBannerClass)}>
                                <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
                                <span><LocalizedError error={loadError} /></span>
                            </div>
                        )}

                        {!loading && indexedGroups.map(group => {
                            const groupLabelId = `${listboxId}-${group.id}-label`;
                            return (
                                <div key={group.id} role="group" aria-labelledby={groupLabelId} className="py-1">
                                    <div id={groupLabelId} className={cn("px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider", chromeSubtleTextClass)}>
                                        {t.owned(group.label)}
                                    </div>
                                    <div className="space-y-0.5 px-1.5">
                                        {group.results.map(({ result, index }) => {
                                            const Icon = TYPE_ICONS[result.type];
                                            const selected = index === selectedIndex;
                                            return (
                                                <button
                                                    id={optionId(result)}
                                                    key={result.id}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={selected}
                                                    onPointerMove={event => { if (event.pointerType === "mouse") setSelectedIndex(index); }}
                                                    onMouseDown={event => {
                                                        event.preventDefault();
                                                        executeResult(result);
                                                    }}
                                                    className={cn(chromeListItemClass, selected && chromeListItemActiveClass)}
                                                >
                                                    <span className={cn(
                                                        chromeListIconClass,
                                                        result.type === "action"
                                                            ? "border-[color:var(--ui-badge-cyan-border)] bg-[color:var(--ui-badge-cyan-bg)] text-[color:var(--ui-badge-cyan-text)]"
                                                            : ""
                                                    )}>
                                                        <Icon size={15} />
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-semibold">{result.type === "action" ? t.owned(result.title) : result.title}</span>
                                                        <span className={cn("block truncate text-xs", chromeSubtleTextClass)}>{result.type === "action" ? t.owned(result.subtitle) : result.subtitle}</span>
                                                    </span>
                                                    <ArrowRight size={14} className={cn(
                                                        "flex-shrink-0 transition-opacity",
                                                        selected ? "text-[color:var(--ui-form-accent)] opacity-100" : "text-[color:var(--text-muted)] opacity-0"
                                                    )} />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}

                        {!loading && !loadError && !hasResults && (
                            <div className={chromeEmptyStateClass}>
                                {emptyMessage}
                            </div>
                        )}
                        {!loading && !trimmedQuery && hasResults && (
                            <div className={cn("border-t border-[color:var(--ui-panel-header-border)] px-4 py-2 text-xs", chromeSubtleTextClass)}>
                                {t("Type at least two characters to search records.")}</div>
                        )}
                    </div>
                </div>
            )}
            </div>

            <Dialog
                open={mobileOpen && compactLayout && !disabled}
                onClose={() => setMobileOpen(false)}
                title={t("Search this branch")}
                description={<span className="max-sm:sr-only">{t("Find students, payments, seats, shifts, staff, and available actions.")}</span>}
                placement="bottom"
                className="ui-branch-search max-w-none px-3"
                contentClassName="max-sm:mt-3"
            >
                <div className="relative group">
                    <Search className={chromeInputIconClass} size={18} aria-hidden="true" />
                    <input
                        data-dialog-initial-focus
                        role="combobox"
                        type="search"
                        enterKeyHint="search"
                        autoComplete="off"
                        value={query}
                        placeholder={t.owned(placeholder)}
                        onChange={event => updateQuery(event.target.value)}
                        onKeyDown={handleKeyDown}
                        aria-label={t("Search current branch")}
                        aria-autocomplete="list"
                        aria-haspopup="listbox"
                        aria-expanded="true"
                        aria-controls={mobileListboxId}
                        aria-activedescendant={selectedIndex >= 0 && flatResults[selectedIndex]
                            ? optionId(flatResults[selectedIndex], mobileListboxId)
                            : undefined}
                        className={cn(chromeInputClass, "min-h-11 text-base")}
                    />
                    <span className="sr-only" role="status" aria-live="polite">
                        {resultStatus}
                    </span>
                </div>
                <div className="mt-3 overflow-hidden rounded-[var(--ui-radius-control)] border border-[color:var(--ui-panel-border)]">
                    {mobileResults}
                </div>
            </Dialog>
        </div>
    );
}
