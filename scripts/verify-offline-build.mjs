import { existsSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { parse } from "dotenv";
import { pnpmLauncher } from "./worktree-setup.mjs";

// Next loads this checkout's dotenv files during a build. Mask provider settings
// from those files as well as the parent process before starting the compiler.
const files = [".env", ".env.local", ".env.production", ".env.production.local"];
const local = Object.assign({}, ...files.filter(existsSync).map(path => parse(readFileSync(path))));
const env = { ...process.env };
for (const key of new Set([...Object.keys(local), ...Object.keys(env)])) {
    if (/^(?:NEXT_PUBLIC_)?(?:CLERK_|RAZORPAY|META_|WHATSAPP|GEMINI|GOOGLE_API|IMPORT_|CRON_|WORKFLOW_|VERCEL_|OPENAI_|ANTHROPIC_|RESEND_)/i.test(key)) env[key] = "";
}
const unavailable = "postgresql://postgres@127.0.0.1:1/lab_lords_offline_build_test";
Object.assign(env, {
    NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", NEXT_DISABLE_TURBOPACK: "1",
    DATABASE_URL: unavailable, DIRECT_URL: unavailable, ACCELERATE_URL: "",
    // Clerk validates the public key's hostname and trailing dollar sign.
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("offline-build.invalid$").toString("base64")}`,
    CLERK_SECRET_KEY: "sk_test_offline_build_placeholder",
    RAZORPAY_MODE: "TEST", RAZORPAY_BILLING_WRITES_ENABLED: "false", META_WHATSAPP_MODE: "TEST",
    WHATSAPP_INTEGRATION_ENABLED: "false",
});

const pnpm = pnpmLauncher();
if (!pnpm) throw new Error("Local pnpm CLI missing");
env.COREPACK_ENABLE_AUTO_PIN = "0";
env.COREPACK_ENABLE_NETWORK = "0";
const secrets = [...new Set([...Object.entries(local), ...Object.entries(process.env), ...Object.entries(env)]
    .filter(([key, value]) => /KEY|SECRET|TOKEN|PASSWORD|DATABASE_URL|DIRECT_URL/.test(key) && typeof value === "string" && value.length >= 8)
    .map(([, value]) => value))];
// The public browser fixture must start Next with the same isolated settings as the build.
const command = process.argv[2] === "--serve-public"
    ? ["start", "--hostname", "localhost", "--port", "4473"]
    : ["build"];
const child = spawn(pnpm[0], [...pnpm[1], ...command], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
child.on("error", () => { process.stderr.write("Offline build process could not start\n"); process.exitCode = 1; });
for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => {
    let output = chunk.toString();
    for (const value of secrets) output = output.replaceAll(value, "[redacted]");
    process.stdout.write(output);
});
child.on("exit", code => { process.exitCode = code ?? 1; });
