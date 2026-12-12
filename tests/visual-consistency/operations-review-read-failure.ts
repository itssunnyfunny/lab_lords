import { apiClient } from "@/lib/api/core";

const readFailures = {
    account: { page: "/account/preferences", api: "/api/users/me" },
    students: { page: "/branch/pilot/students", api: "/api/branches/pilot/students" },
    invites: { page: "/branch/pilot/staff", api: "/api/branches/pilot/staff-invites" },
} as const;

/** Each walkthrough link loads a fresh preview document and fails one sample GET in that tab. */
export function armReviewReadFailure() {
    const key = new URLSearchParams(window.location.search).get("reviewFailure");
    if (key !== "account" && key !== "students" && key !== "invites") return;
    if (document.querySelector("#design-review strong")?.textContent !== "Working design") return;
    const scenario = readFailures[key];
    if (window.location.pathname !== scenario.page) return;
    if (key !== "account") {
        let armed = true;
        const clientInterceptor = apiClient.interceptors.request.use(config => {
            const url = new URL(apiClient.getUri(config), window.location.href);
            if (armed && config.method?.toLowerCase() === "get" && url.origin === window.location.origin && url.pathname === scenario.api) {
                disarm();
                throw new Error("Sample temporarily unavailable");
            }
            return config;
        });
        function disarm() {
            armed = false;
            apiClient.interceptors.request.eject(clientInterceptor);
            window.removeEventListener("pilot:navigation", disarm);
            window.removeEventListener("popstate", disarm);
        }
        window.addEventListener("pilot:navigation", disarm);
        window.addEventListener("popstate", disarm);
        return;
    }
    const originalFetch = window.fetch;
    window.fetch = (input, init) => {
        if (window.location.pathname !== scenario.page) {
            window.fetch = originalFetch;
            return originalFetch.call(window, input, init);
        }
        const request = input instanceof Request ? input : null;
        const url = new URL(request ? request.url : String(input), window.location.href);
        const method = init?.method ?? request?.method ?? "GET";
        // The account form passes a signal. The shell's separate preference bootstrap must succeed.
        const intendedRead = Boolean(init?.signal ?? request?.signal);
        if (intendedRead && method === "GET" && url.origin === window.location.origin && url.pathname === scenario.api) {
            window.fetch = originalFetch;
            return Promise.resolve(Response.json({ error: "Sample temporarily unavailable" }, { status: 503 }));
        }
        return originalFetch.call(window, input, init);
    };
}
