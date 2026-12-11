import path from "node:path";
import { fileURLToPath } from "node:url";

const overlay = fileURLToPath(new URL("./", import.meta.url));

/** Both versions use this routing harness, while @/… resolves to the checkout being reviewed. */
export function operationsReviewRoutes() {
    return {
        name: "operations-review-routes",
        enforce: "pre",
        config() {
            return {
                resolve: {
                    dedupe: ["react", "react-dom", "lucide-react"],
                    alias: [
                        { find: /^next\/navigation$|^\.\/next-navigation$/, replacement: path.join(overlay, "operations-review-navigation.ts") },
                        { find: /^(?:\.\/|\.\.\/application-design-pilot\/)preview-location$/, replacement: path.join(overlay, "operations-review-location.ts") },
                        { find: /^@clerk\/nextjs$/, replacement: path.join(overlay, "operations-review-identity.tsx") },
                    ],
                },
            };
        },
        transformIndexHtml: {
            order: "pre",
            handler(html) {
                const entry = path.join(overlay, "operations-review-entry.tsx").replaceAll("\\", "/");
                return html.replace('src="/main.tsx"', 'src="/@fs/' + encodeURI(entry) + '"');
            },
        },
    };
}
