import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const securityHeaders = [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const privateRouteSources = [
  "/account/:path*",
  "/api/:path*",
  "/app/:path*",
  "/branch/:path*",
  "/invite/:path*",
  "/onboarding/:path*",
  "/org/:path*",
  "/sign-in/:path*",
  "/student-attendance/:path*",
  "/sign-up/:path*",
];

// A nested Git worktree has another Lab Lords lockfile above the application.
const checkoutRoot = dirname(fileURLToPath(import.meta.url));

export const nextConfig: NextConfig = {
  turbopack: { root: checkoutRoot },
  outputFileTracingRoot: checkoutRoot,
  ...(process.env.LAB_LORDS_WORKTREE_RUN === "1" && { experimental: { cpus: 2 } }),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/fonts/application/:file.woff2",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      ...privateRouteSources.map(source => ({
        source,
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      })),
      {
        source: "/branch/:branchId/attendance",
        headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }],
      },
    ];
  },
};

export default withWorkflow(nextConfig);
