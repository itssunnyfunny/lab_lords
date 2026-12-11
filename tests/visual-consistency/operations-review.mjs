import { execFileSync, fork } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { localPreviewVite, operationsPreviewAddresses, previewOwnerPlugin } from "../application-design-pilot/preview-server.mjs";
import { designReviewControl } from "./design-review-control.mjs";
import { operationsReviewFixtures } from "./operations-review-fixtures.mjs";
import { operationsReviewRoutes } from "./operations-review-routes.mjs";
import { publicReviewPlugin } from "./public-review-plugin.mjs";

const addresses = operationsPreviewAddresses();
const versions = {
    working: { label: "Working design", ...addresses.working },
    main: { label: "Original main", ...addresses.reference },
};
const entry = "/branch/pilot?mode=after&lang=en";

async function serve(versionName, singleVersion) {
    const current = versions[versionName];
    const alternate = versions[versionName === "main" ? "working" : "main"];
    const dependencies = path.resolve("node_modules");
    const { createServer } = await localPreviewVite();

    const server = await createServer({
        // Keep sample responses identical. The config resolves application files from each checkout's cwd.
        configFile: path.join(import.meta.dirname, "vite.config.ts"),
        envDir: false,
        cacheDir: path.resolve("test-results/operations-review/vite"),
        server: {
            host: "127.0.0.1",
            port: current.port,
            strictPort: true,
            fs: { allow: [process.cwd(), dependencies, import.meta.dirname] },
        },
        plugins: [previewOwnerPlugin(versionName === "main" ? "reference" : "working"), operationsReviewRoutes(), publicReviewPlugin(), operationsReviewFixtures(), designReviewControl({
            currentLabel: current.label,
            alternateLabel: alternate.label,
            alternateOrigin: singleVersion ? undefined : alternate.origin,
        })],
    });
    await server.listen();
    console.log(`${current.label}: ${current.origin}${entry}`);
    process.send?.("ready");
}

function launch(reference, only, checkFile) {
    const working = realpathSync(".");
    const main = only === "working" ? undefined : realpathSync(reference ?? path.resolve("..", "core-operations-main"));
    if (working === main) throw new Error("Choose a separate checkout for the original main preview.");
    const children = [];
    function stop() {
        for (const child of children) child.kill();
    }
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    process.on("exit", stop);
    for (const [name, cwd] of Object.entries({ working, main })) {
        if (only && name !== only) continue;
        const env = { ...process.env };
        if (name === "main") {
            const gitCommon = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim();
            env.PILOT_FONT_STATIC_ROOT = path.resolve(env.PILOT_FONT_STATIC_ROOT || path.join(path.dirname(gitCommon), ".next/static"));
        }
        // The existing fixture config resolves source, styles and API adapters from cwd.
        const child = fork(import.meta.filename, only ? ["--serve", name, "--single"] : ["--serve", name], {
            cwd, env,
        });
        children.push(child);
        let verified = false;
        if (checkFile) child.once("message", message => {
            if (message !== "ready") return;
            const check = fork(path.join(import.meta.dirname, checkFile), [main || "", only], { cwd: working });
            children.push(check);
            check.once("exit", code => { verified = true; process.exitCode = code ?? 1; stop(); });
        });
        child.once("exit", code => {
            if (code) process.exitCode = code;
            else if (checkFile && !verified) process.exitCode = 1;
            stop();
        });
    }
}

if (process.argv[2] === "--serve") {
    process.once("disconnect", () => process.exit());
    await serve(process.argv[3], process.argv[4] === "--single");
} else {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
        only: { type: "string" }, verify: { type: "boolean" }, "verify-design": { type: "boolean" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.log("pnpm preview:operations [--only working|main] [--verify | --verify-design] [reference-worktree]");
    } else {
        if (positionals.length > 1 || (values.only !== undefined && !["working", "main"].includes(values.only))) {
            throw new Error("Use --only working or --only main to start a single preview.");
        }
        if (values.verify && !values.only) throw new Error("--verify requires --only working or --only main.");
        if (values["verify-design"] && (values.only !== "working" || values.verify))
            throw new Error("--verify-design requires --only working and runs independently of --verify.");
        const checkFile = values["verify-design"] ? "operations-design-check.mjs" : values.verify ? "operations-review-smoke.mjs" : null;
        launch(positionals[0], values.only, checkFile);
    }
}
