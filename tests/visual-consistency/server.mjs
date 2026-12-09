import { localPreviewVite, previewOwnerPlugin } from "../application-design-pilot/preview-server.mjs";
const { createServer } = await localPreviewVite();
const server = await createServer({ plugins: [previewOwnerPlugin("visual")], configFile: "tests/visual-consistency/vite.config.ts" });
await server.listen();
server.printUrls();
