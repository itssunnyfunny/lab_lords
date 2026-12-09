import { createHash } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ports = {
    app: ["PLAYWRIGHT_APP_PORT", 3000],
    pilot: ["PILOT_PORT", 4187],
    visual: ["VISUAL_AUDIT_PORT", 4193],
    working: ["OPERATIONS_REVIEW_PORT", 4201],
    reference: ["OPERATIONS_REFERENCE_PORT", 4202],
};
const ownerPath = "/.well-known/lab-lords-fixture";
const ownerHeader = "x-lab-lords-fixture";
const checkout = fileURLToPath(new URL("../../", import.meta.url));

export function previewAddress(fixture, env = process.env) {
    const [variable, defaultPort] = ports[fixture];
    const value = env[variable];
    const port = value === undefined ? defaultPort : Number(value);
    if (value !== undefined && (!/^\d+$/.test(value) || port < 1 || port > 65535)) {
        throw new Error(`${variable} must be an integer between 1 and 65535`);
    }
    const host = fixture === "app" ? "localhost" : "127.0.0.1";
    return { port, origin: `http://${host}:${port}`, variable };
}

export function operationsPreviewAddresses(env = process.env) {
    const working = previewAddress("working", env);
    const reference = previewAddress("reference", env);
    if (working.port === reference.port) {
        throw new Error("OPERATIONS_REVIEW_PORT and OPERATIONS_REFERENCE_PORT must use different ports.");
    }
    return { working, reference };
}

export async function localPreviewVite(root = process.cwd()) {
    const modules = path.join(realpathSync.native(root), "node_modules");
    const manifest = path.join(modules, "vitest/package.json");
    if (existsSync(manifest) && !path.relative(modules, realpathSync.native(modules))) {
        const vite = createRequire(realpathSync.native(manifest)).resolve("vite");
        const relative = path.relative(modules, realpathSync.native(vite));
        if (!path.isAbsolute(relative) && !relative.startsWith(`..${path.sep}`)) {
            return import(pathToFileURL(vite).href);
        }
    }
    throw new Error(`Prepare checkout-local dependencies in ${root} before starting the fixture.`);
}

function fixtureOwner(fixture, root) {
    const checkoutPath = realpathSync.native(root);
    const source = fixture === "pilot" && process.env.PILOT_SOURCE_ROOT
        ? realpathSync.native(path.resolve(root, process.env.PILOT_SOURCE_ROOT))
        : checkoutPath;
    return createHash("sha256").update([fixture, checkoutPath, source].join("\0")).digest("hex");
}

export function previewOwnerPlugin(fixture, root = process.cwd()) {
    const owner = fixtureOwner(fixture, root);
    return {
        name: "lab-lords-preview-owner",
        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                if (request.url !== ownerPath) return next();
                response.writeHead(204, { [ownerHeader]: owner, "Cache-Control": "no-store" });
                response.end();
            });
        },
    };
}

export async function verifiedPreviewOrigin(fixture, address = previewAddress(fixture), root = checkout) {
    const { origin, variable } = address;
    const response = await fetch(origin + ownerPath, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
    });
    if (response.status !== 204 || response.headers.get(ownerHeader) !== fixtureOwner(fixture, root)) {
        throw new Error(`${origin} does not serve this checkout's ${fixture} fixture. Choose a free ${variable} and restart the fixture and its client.`);
    }
    return origin;
}
