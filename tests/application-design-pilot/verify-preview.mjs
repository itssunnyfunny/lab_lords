import { verifiedPreviewOrigin } from "./preview-server.mjs";

export default async function verifyPreview(config) {
    await verifiedPreviewOrigin(config.metadata.previewFixture);
}
