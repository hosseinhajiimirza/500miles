# syntax=docker/dockerfile:1.7

# 500 Miles — production image
# Multi-stage build on top of Next.js `output: "standalone"`.
# The final image contains no npm, no source code and no devDependencies.

ARG NODE_VERSION=24

# ---------------------------------------------------------------- base
FROM node:${NODE_VERSION}-alpine AS base
WORKDIR /app
# Telemetry is opt-out; keep it off in every stage.
ENV NEXT_TELEMETRY_DISABLED=1

# ---------------------------------------------------------------- deps
# Installed separately so the npm layer is cached until package-lock.json changes.
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

# ---------------------------------------------------------------- builder
FROM base AS builder
ENV NODE_ENV=production
# Emit .next/standalone for the runtime image (see next.config.ts).
ENV DOCKER_BUILD=1
# Keep the build worker pool small. Build hosts can have many CPUs but a low
# PID/thread limit, which makes Next 16 spawn 30+ workers and abort inside
# Rust/Tokio ("OS can't spawn worker thread: Resource temporarily unavailable").
# Override with --build-arg NEXT_BUILD_CPUS=1 on very constrained builders.
ARG NEXT_BUILD_CPUS=2
ENV NEXT_BUILD_CPUS=${NEXT_BUILD_CPUS}

# NEXT_PUBLIC_* values are inlined into the client bundle at BUILD time,
# so they must be passed as build args, not runtime environment variables.
ARG NEXT_PUBLIC_SITE_URL=https://500miles.ir
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------------------------------------------------------------- dev
# Used by compose.dev.yaml for hot reload. Not part of the production image.
FROM base AS dev
ENV NODE_ENV=development
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0", "--port", "3000"]

# ---------------------------------------------------------------- runner
FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

LABEL org.opencontainers.image.title="500 Miles" \
      org.opencontainers.image.description="Weekend trip planner from Tehran to Gilan" \
      org.opencontainers.image.licenses="MIT"

# Run as an unprivileged user; the app never needs root at runtime.
RUN addgroup -S -g 1001 nodejs \
    && adduser -S -D -u 1001 -G nodejs nextjs \
    && mkdir -p /app/.data \
    && chown -R nextjs:nodejs /app/.data

# `standalone` ships its own server.js and the traced node_modules subset.
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

# Uses Node's built-in fetch — no curl/wget needed in the image.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server.js"]
