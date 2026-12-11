// Keep navigation events, history indices and Basic's unsaved-work handling in the existing shim.
import { usePathname } from "@/tests/visual-consistency/navigation";
export * from "@/tests/visual-consistency/navigation";

type ReviewParams = { branchId?: string; orgId?: string; changeId?: string; studentId?: string; sessionId?: string; token?: string };

export function reviewRouteParams(pathname: string): ReviewParams {
    const [, family, id, section, detail, extra] = pathname.split("/");
    const params: ReviewParams = {};
    try {
        if (id && family === "branch") {
            params.branchId = decodeURIComponent(id);
            if (section === "students" && detail && !extra) params.studentId = decodeURIComponent(detail);
            if (section === "onboarding" && detail === "import" && extra) params.sessionId = decodeURIComponent(extra);
        } else if (id && family === "org") {
            params.orgId = decodeURIComponent(id);
            if (section === "billing" && detail === "processing" && extra) params.changeId = decodeURIComponent(extra);
        } else if (id === "billing" && family === "account" && section && detail === "processing" && extra) {
            params.orgId = decodeURIComponent(section);
            params.changeId = decodeURIComponent(extra);
        } else if (id && family === "invite") {
            params.token = decodeURIComponent(id);
        }
    } catch {
        // Malformed percent-encoded segments are handled by the unmatched route view.
        return {};
    }
    return params;
}

export function useParams() {
    return reviewRouteParams(usePathname());
}
