import type { BranchReport } from "@/ai/contracts/branchReport";
import { dashboardToday } from "@/lib/dashboardMath";
import { LANGUAGE_TAGS, type InterfaceLanguage } from "@/lib/i18n/language";

// Paper and the offline file share the same document-language React tree.
// No branch or model text is interpolated into the document shell.
const paper = `
    .ai-report-print-root {
        max-width: 860px; margin: auto; font: 14px/1.5 "Nirmala UI", Arial, sans-serif;
        color-scheme: light; color: CanvasText; overflow-wrap: anywhere; font-variant-numeric: tabular-nums;
    }
    .ai-report-print-root :is(h1,h2,h3,p,ol) { margin: 0; color: inherit; }
    .ai-report-print-root h1 { font-size: 1.9em; }
    .ai-report-print-root h2 { margin: 1em 0 .4em; padding-bottom: .25em; border-bottom: 1px solid GrayText; font-size: 1.25em; break-after: avoid; }
    .ai-report-print-root h3 { font-size: 1em; margin-top: .5em; }
    .ai-report-print-root .report-grid > .contents { display: contents; }
    .ai-report-print-root section { padding: 0; border: 0; box-shadow: none; overflow: visible; }
    .ai-report-print-root section div { padding: 0; background: transparent; }
    .ai-report-print-root .report-metrics { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1em; margin: 1em 0; }
    .ai-report-print-root .report-metrics > div { display: flex; flex-direction: column; justify-content: space-between; }
    .ai-report-print-root .report-metrics strong { font-size: 1.45em; }
    .ai-report-print-root .report-metrics-wide { grid-template-columns: 1fr; }
    .ai-report-print-root ol { list-style: decimal; padding-left: 1.5em; }
    .ai-report-print-root li, .ai-report-print-root .report-meter { break-inside: avoid; margin: .6em 0; }
    .ai-report-print-root .report-meter > div:first-child { display: flex; justify-content: space-between; gap: 1em; }
    .ai-report-print-root .report-meter > [aria-hidden=true] { margin-top: .2em; height: auto; border-bottom: 1px solid GrayText; }
    .ai-report-print-root .report-meter > [aria-hidden=true] > div { border-top: .26em solid currentColor; }
    @media (min-width: 680px), print {
        .ai-report-print-root .report-metrics { grid-template-columns: repeat(4, 1fr); }
        .ai-report-print-root .report-metrics-wide { grid-template-columns: repeat(2, 1fr); }
        .ai-report-print-root .report-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 2em; }
    }
    @media print {
        @page { size: A4; margin: 14mm; }
        .ai-report-print-root { font-size: 11px; }
    }
`;

export const reportDocumentStyles = `
    .ai-report-print-root { display: none; }
    @media print {
        body *:not(:has(.ai-report-print-root), .ai-report-print-root, .ai-report-print-root *) { display: none !important; }
        body, body *:has(.ai-report-print-root) {
            display: block !important; position: static !important; overflow: visible !important;
            margin: 0 !important; padding: 0 !important; height: auto !important; width: auto !important;
        }
        .ai-report-print-root { display: block; }
        ${paper}
    }
`;

export function downloadReport(article: HTMLElement, meta: BranchReport["meta"], language: InterfaceLanguage) {
    const html = `<!doctype html><html lang="${LANGUAGE_TAGS[language]}">
        <head><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Lab Lords</title><style>${paper}</style></head><body>${article.outerHTML}</body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    const slug = meta.branchName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    link.download = "ai-report-" + (slug || "branch") + "-" + dashboardToday(new Date(meta.asOf), meta.timezone) + ".html";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
