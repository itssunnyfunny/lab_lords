import { tsImport } from "tsx/esm/api";
import { operationsBranchFixtures } from "./operations-branch-fixtures.mjs";
import { operationsSupportRead, operationsSupportMutation } from "./operations-support-fixtures.mjs";

function send(response, status, json, format = "json") {
    response.statusCode = status;
    response.setHeader("Cache-Control", "no-store");
    if (format === "csv") {
        const cell = value => {
            const text = String(value);
            const safe = typeof value === "string" && /^[\s\u0000-\u001f]*[=+\-@]/u.test(text) ? "'" + text : text;
            return '"' + safe.replaceAll('"', '""') + '"';
        };
        response.setHeader("Content-Type", "text/csv; charset=utf-8");
        response.end([json.columns, ...json.rows].map(row => row.map(cell).join(",")).join("\r\n"));
    } else {
        response.setHeader("Content-Type", "application/json; charset=utf-8");
        response.end(JSON.stringify(json));
    }
}

async function jsonBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > 1024 * 1024) throw new Error("The preview request is too large.");
        chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

// Invoke only the known in-memory pilot adapter, without network or real APIs.
// Both the read projections and original collection routes share this instance.
async function sourceRead(adapter, request, url) {
    let body;
    const reply = { statusCode: 200, setHeader() {}, end(raw) { body = JSON.parse(raw); } };
    await adapter({ url, headers: request.headers, method: "GET" }, reply, () => {});
    if (reply.statusCode >= 400) throw Object.assign(new Error(body?.error || "Sample data unavailable."), { status: reply.statusCode });
    return body;
}

export function operationsReviewFixtures() {
    const branch = operationsBranchFixtures();
    return {
        name: "core-operations-review-fixtures",
        enforce: "pre",
        configureServer(server) {
            let adapter;
            server.middlewares.use(async (request, response, next) => {
                const url = new URL(request.originalUrl || request.url, "http://127.0.0.1");
                if (!url.pathname.startsWith("/api/")) return next();
                try {
                    // Both child processes load the adapter shipped beside this plugin,
                    // including when the reference checkout is on an older revision.
                    adapter ??= tsImport("../application-design-pilot/synthetic-api.ts", import.meta.url)
                        .then(module => module.createSyntheticApiMiddleware());
                    const core = await adapter;
                    const method = request.method || "GET";
                    if (method === "GET") {
                        let sample = await operationsSupportRead(url, request, id => server.ssrLoadModule(id));
                        if (sample === undefined) sample = await branch.read(url, path => sourceRead(core, request, path), id => server.ssrLoadModule(id));
                        if (sample !== undefined) {
                            if (url.pathname === "/api/branches/pilot/import-sessions/template" && Buffer.isBuffer(sample.body)) {
                                response.setHeader("Content-Type", sample.contentType);
                                response.setHeader("Content-Disposition", 'attachment; filename="' + sample.fileName.replace(/[^\w.-]/g, "_") + '"');
                                response.setHeader("Cache-Control", "no-store");
                                return response.end(sample.body);
                            }
                            const csv = url.pathname === "/api/branches/pilot/reports" && url.searchParams.get("format") === "csv";
                            return send(response, 200, sample, csv ? "csv" : "json");
                        }
                    } else {
                        const update = operationsSupportMutation(url, method) || branch.mutation(url, method);
                        if (update) {
                            const body = await jsonBody(request);
                            const result = await update(body, request);
                            return send(response, result.status, result.json);
                        }
                    }
                    return await core(request, response, next);
                } catch (error) {
                    return send(response, error.status || 400, { error: error.status ? error.message : "The paired preview could not load this sample." });
                }
            });
        },
    };
}
