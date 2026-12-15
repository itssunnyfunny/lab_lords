import path from "node:path";
const config = {
    root: path.resolve("tests/localization-browser"),
    // The receipt renderer loads the same Devanagari font files as the app.
    publicDir: path.resolve("public"),
    resolve: { alias: {
        "@": path.resolve("."),
        "next/link": path.resolve("tests/localization-browser/next-link.tsx"),
        "next/navigation": path.resolve("tests/application-design-pilot/next-navigation.ts"),
    } },
    esbuild: { jsx: "automatic" },
    server: { host: "127.0.0.1", port: 4179, strictPort: true },
};
export default config;
