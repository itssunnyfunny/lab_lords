import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { localPreviewVite, operationsPreviewAddresses, previewAddress, previewOwnerPlugin, verifiedPreviewOrigin } from "./preview-server.mjs";

test("a fixture missing local packages cannot borrow its parent's installation", async () => {
    await assert.rejects(localPreviewVite(import.meta.dirname), /Prepare checkout-local dependencies/);
});

test("each fixture preserves its default and accepts an independent loopback port", () => {
    assert.equal(previewAddress("app", {}).origin, "http://localhost:3000");
    assert.equal(previewAddress("app", { PLAYWRIGHT_APP_PORT: "3101" }).origin, "http://localhost:3101");
    assert.throws(() => operationsPreviewAddresses({ OPERATIONS_REVIEW_PORT: "4202" }), /different ports/);
    for (const [fixture, variable, defaultPort] of [
        ["pilot", "PILOT_PORT", 4187],
        ["visual", "VISUAL_AUDIT_PORT", 4193],
        ["working", "OPERATIONS_REVIEW_PORT", 4201],
        ["reference", "OPERATIONS_REFERENCE_PORT", 4202],
    ]) {
        assert.equal(previewAddress(fixture, {}).port, defaultPort);
        assert.equal(previewAddress(fixture, { [variable]: "4315" }).origin, "http://127.0.0.1:4315");
        for (const value of ["", " ", "-1", "4.5", "0", "65536", "http://example.invalid"]) {
            assert.throws(() => previewAddress(fixture, { [variable]: value }), new RegExp(variable));
        }
    }
});

test("reusing a preview verifies the checkout and the fixture, even for a server returning 200", async t => {
    const server = createServer();
    previewOwnerPlugin("pilot").configureServer({ middlewares: {
        use(handler) {
            server.on("request", (request, response) => handler(request, response, () => response.end("fixture")));
        },
    } });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    const address = previewAddress("pilot", { PILOT_PORT: String(server.address().port) });
    assert.equal(await verifiedPreviewOrigin("pilot", address), address.origin);
    await assert.rejects(verifiedPreviewOrigin("visual", address), /does not serve this checkout/);
    await assert.rejects(verifiedPreviewOrigin("pilot", address, import.meta.dirname), /does not serve this checkout/);
    const homepage = await fetch(address.origin);
    assert.equal(await homepage.text(), "fixture");

    server.removeAllListeners("request");
    server.on("request", (_request, response) => response.end("unrelated app"));
    await assert.rejects(verifiedPreviewOrigin("pilot", address), /Choose a free PILOT_PORT/);
});
