import { fileURLToPath } from "node:url";

export function publicReviewPlugin() {
    const strings = fileURLToPath(new URL("./public-review-strings.ts", import.meta.url));
    return {
        name: "paired-public-pages",
        enforce: "pre",
        config() {
            return {
                resolve: { alias: [{ find: "@/lib/public-i18n/server", replacement: strings }] },
                // Next substitutes these in public page modules. The preview uses the
                // same source defaults without importing a developer's environment.
                define: {
                    "process.env.NEXT_PUBLIC_SITE_URL": "undefined",
                    "process.env.NEXT_PUBLIC_SUPPORT_EMAIL": "undefined",
                    "process.env.NEXT_PUBLIC_BUSINESS_ADDRESS": "undefined",
                },
            };
        },
        transform(code, id) {
            // Only these leaf renderers await request-language lookup. The paired
            // client has the locale immediately; preserve the checkout's JSX.
            if (!id.replaceAll("\\", "/").includes("/components/") || !code.includes('from "@/lib/public-i18n/server"')) return;
            return code.replace(
                /^export async function ([A-Z]\w*\([^\n]*\{\r?\n\s*const \{[^\n;]+\} = )await publicStrings\(\)/gm,
                "export function $1publicStrings()",
            );
        },
    };
}
