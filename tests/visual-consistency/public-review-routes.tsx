import { useEffect, useState, type ReactNode } from "react";
import { PublicDraftProvider } from "@/components/landing/PublicDraftProvider";
import { publicRoute } from "@/lib/public-i18n/routes";

const pages = {
    "/": () => import("@/app/page"),
    "/features": () => import("@/app/features/page"),
    "/pricing": () => import("@/app/pricing/page"),
    "/how-it-works": () => import("@/app/how-it-works/page"),
    "/about": () => import("@/app/about/page"),
    "/faq": () => import("@/app/faq/page"),
    "/contact": () => import("@/app/contact/page"),
    "/support": () => import("@/app/support/page"),
    "/privacy": () => import("@/app/privacy/page"),
    "/terms": () => import("@/app/terms/page"),
    "/refund-policy": () => import("@/app/refund-policy/page"),
    "/shipping-delivery-policy": () => import("@/app/shipping-delivery-policy/page"),
    "/cookies": () => import("@/app/cookies/page"),
};

async function renderPublicPage(path: string) {
    if (path.startsWith("/software/")) {
        const { default: Software } = await import("@/app/software/[slug]/page");
        return Software({ params: Promise.resolve({ slug: path.slice("/software/".length) }) });
    }
    const { default: Page } = await pages[path as keyof typeof pages]();
    return Page();
}

function PublicPage({ path }: { path: string }) {
    const [content, setContent] = useState<ReactNode>(null);
    const [error, setError] = useState<Error>();
    useEffect(() => {
        let current = true;
        renderPublicPage(path).then(page => { if (current) setContent(page); })
            .catch(cause => { if (current) setError(cause); });
        return () => { current = false; };
    }, [path]);
    if (error) throw error;
    return content ?? <p role="status">Loading page…</p>;
}

export function publicReviewRoute(pathname: string): ReactNode | null {
    const route = publicRoute(pathname);
    if (!route) return null;
    return <PublicDraftProvider><PublicPage key={pathname} path={route.path} /></PublicDraftProvider>;
}
