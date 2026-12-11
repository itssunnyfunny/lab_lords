/** Preserve the review scenario while the real application's own query and hash change. */
export function withPreviewPlan(href: string) {
    if (!href.startsWith("/") || href.startsWith("//")) return href;
    const current = new URLSearchParams(window.location.search);
    const target = new URL(href, window.location.origin);
    for (const key of ["plan", "lang", "role", "identity", "mode", "legacy", "state", "scenario"]) {
        const value = current.get(key);
        if (value !== null && !target.searchParams.has(key)) target.searchParams.set(key, value);
    }
    return target.pathname + target.search + target.hash;
}
