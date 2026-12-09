import { localPreviewVite, previewOwnerPlugin } from "./preview-server.mjs";

const { createServer } = await localPreviewVite();
const server = await createServer({ plugins: [previewOwnerPlugin("pilot")], configFile: "tests/application-design-pilot/vite.config.ts" });
await server.listen();
server.printUrls();
