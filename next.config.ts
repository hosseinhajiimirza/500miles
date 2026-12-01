import type { NextConfig } from "next";

// Enabled only for container builds (DOCKER_BUILD=1 is set by the Dockerfile).
// Regular builds, including Vercel, keep Next's default output; `standalone`
// has caused platform-specific deploy failures on Vercel.
const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  // Next sizes its build worker pool as `available CPUs - 1`. Inside build
  // containers that can be dozens of workers, and each one may start its own
  // threads; on hosts with a low PID/thread limit the Rust/Tokio workers abort
  // with "OS can't spawn worker thread: Resource temporarily unavailable".
  // The Dockerfile sets NEXT_BUILD_CPUS=2 so container builds stay small.
  experimental: (() => {
    const raw = process.env.NEXT_BUILD_CPUS;
    if (!raw) return undefined;
    const cpus = Number.parseInt(raw, 10);
    if (!Number.isFinite(cpus) || cpus < 1) return undefined;
    return { cpus: Math.min(16, cpus) };
  })(),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
