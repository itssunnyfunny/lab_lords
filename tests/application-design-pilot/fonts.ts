import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

/** Historical checkouts with next/font/google use their captured Next font assets. */
function readCompiledFontCss(sourceRoot: string, assets: Map<string, Buffer>) {
    const root = path.resolve(process.env.PILOT_FONT_STATIC_ROOT || path.join(sourceRoot, ".next/static"));
    const chunks = path.join(root, "chunks");
    const faces = readdirSync(chunks).filter(file => file.endsWith(".css"))
        .flatMap(file => readFileSync(path.join(chunks, file), "utf8").match(/@font-face\{[^}]+\}/g) ?? [])
        .filter(face => /src:url/.test(face) && !/Fallback|fallback/.test(face));
    const css = faces.map(face => face.replace(/url\((?:\.\.\/media\/|\/[_]next\/static\/media\/)([^)]+)\)/g, (_, file: string) => {
        if (!/^[\w.~\-]+\.woff2$/.test(file)) throw new Error("Unexpected build font filename");
        assets.set(`/pilot-fonts/${file}`, readFileSync(path.join(root, "media", file)));
        return `url(/pilot-fonts/${file})`;
    })).join("\n");
    for (const family of ["Inter", "Playfair Display", "Noto Sans Devanagari"]) {
        if (!css.includes(`font-family:${family};`)) throw new Error(`Missing ${family}: run pnpm build before the synthetic preview.`);
    }
    return css + "\nbody { --font-inter: 'Inter'; --font-manrope: 'Manrope'; --font-geist-mono: 'Geist Mono'; --font-devanagari: 'Noto Sans Devanagari'; }";
}

export function pilotFonts(sourceRoot = process.cwd()) {
    const assets = new Map<string, Buffer>();
    // Each fixture imports the selected application's globals, including its font
    // faces and body variables when that checkout supplies the checked-in fonts.
    const compiled = existsSync(path.join(sourceRoot, "styles/application-fonts.css"))
        ? "" : readCompiledFontCss(sourceRoot, assets);
    const css = compiled + "\n.pilot-public-display-font { --font-public-display: 'Playfair Display'; }";
    return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
        if (request.url === "/pilot-fonts.css") {
            response.setHeader("Content-Type", "text/css"); response.end(css); return;
        }
        const font = assets.get(request.url ?? "");
        if (font) { response.setHeader("Content-Type", "font/woff2"); response.end(font); return; }
        next();
    };
}
