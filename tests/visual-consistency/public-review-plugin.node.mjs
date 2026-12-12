import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { publicReviewPlugin } from "./public-review-plugin.mjs";

test("active and retired software pages render through synchronous public components", () => {
    const plugin = publicReviewPlugin();
    for (const component of ["software/SoftwareLandingPage", "software/LegacyAudiencePage", "landing/MarketingShell", "landing/PublicPageSections"]) {
        const file = new URL("../../components/" + component + ".tsx", import.meta.url);
        const source = readFileSync(file, "utf8");
        const result = plugin.transform(source, file.pathname) ?? source;
        assert.doesNotMatch(result, /export async function|await publicStrings\(\)/, component);
    }
});

test("other async operations keep their original semantics", () => {
    const source = [
        'import { publicStrings } from "@/lib/public-i18n/server";',
        "export async function PublicHeader() {",
        "    const { t } = await publicStrings();",
        "    return t('Title');",
        "}",
        "export async function fetchContent() { return await fetch('/test'); }",
    ].join("\n");
    const result = publicReviewPlugin().transform(source, "/checkout/components/example/Header.tsx");
    assert.match(result, /export function PublicHeader\(/);
    assert.match(result, /export async function fetchContent\(/);
});
