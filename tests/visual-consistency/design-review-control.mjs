const reviewStyles = `
    [data-testid="synthetic-pilot-label"] { display: none; }
    #design-review {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0 1rem;
        padding: 0 max(.875rem, env(safe-area-inset-left));
        border-bottom: 1px solid #cbd5ce;
        background: #edf3ee;
        color: #233e30;
        font: .875rem/1.3 system-ui, sans-serif;
    }
    #design-review a {
        display: inline-flex;
        align-items: center;
        min-height: 2.75rem;
        color: #165535;
        font-weight: 600;
        text-decoration: underline;
        text-underline-offset: .18em;
    }
    #design-review a:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
`;

const syncReviewLink = `
    const link = document.querySelector("#design-review [data-review-switch]");
    const update = () => {
        link.href = link.origin + location.pathname + location.search + location.hash;
    };
    update();
    for (const event of ["pilot:navigation", "popstate", "hashchange", "pageshow"]) {
        window.addEventListener(event, update);
    }
    link.addEventListener("click", update);
    link.addEventListener("contextmenu", update);
`;

// Vite inserts tag children as HTML. The two labels are displayed as plain text.
function escapeText(value) {
    return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function designReviewControl({ currentLabel, alternateLabel, alternateOrigin }) {
    return {
        name: "lab-lords-design-review-control",
        transformIndexHtml() {
            return [
                { tag: "style", children: reviewStyles, injectTo: "head" },
                {
                    tag: "nav",
                    attrs: { id: "design-review", "aria-label": "Design review" },
                    children: [
                        {
                            tag: "span",
                            children: [
                                { tag: "strong", children: escapeText(currentLabel) },
                                { tag: "span", children: " · Sample data" },
                            ],
                        },
                        ...(alternateOrigin ? [{
                            tag: "a",
                            attrs: { href: new URL(alternateOrigin).origin, "data-review-switch": "" },
                            children: "View " + escapeText(alternateLabel),
                        }] : []),
                        { tag: "a", attrs: { href: "/__review" }, children: "Sample pages" },
                    ],
                    injectTo: "body-prepend",
                },
                ...(alternateOrigin ? [{ tag: "script", attrs: { type: "module" }, children: syncReviewLink, injectTo: "body" }] : []),
            ];
        },
    };
}
