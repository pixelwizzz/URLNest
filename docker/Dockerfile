# Multi-stage hardened production Dockerfile for URLNest.
# Packages the Fastify API, Redis Streams worker, supervisor, migrations, and React/GSAP SPA
# into one non-root image running under tini as PID 1.

# Stage 1: Install workspace dependencies and build all packages.
FROM node:24-alpine AS builder

WORKDIR /app

# Enable corepack so the pinned pnpm version in package.json is used consistently.
RUN corepack enable

# Copy workspace manifests first for deterministic Docker layer caching.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY shared/package.json shared/tsconfig.json ./shared/
COPY backend/package.json backend/tsconfig.json ./backend/
COPY frontend/package.json frontend/tsconfig.json ./frontend/

RUN pnpm install --frozen-lockfile

# Copy workspace sources and build shared, backend, and frontend artifacts.
COPY shared ./shared
COPY backend ./backend
COPY frontend ./frontend

RUN pnpm build

# Prune devDependencies and deploy production-only files for backend + shared.
RUN pnpm --filter @urlnest/backend deploy --prod --legacy /app/deploy

# Stage 2: Minimal non-root runtime image with tini and compiled output.
FROM node:24-alpine AS runtime

LABEL org.opencontainers.image.title="URLNest" \
      org.opencontainers.image.description="Self-hosted URL management platform with asynchronous analytics" \
      org.opencontainers.image.source="https://github.com/urlnest/urlnest"

# Install tini for proper PID 1 signal forwarding and zombie reaping.
RUN apk add --no-cache tini

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    APP_PORT=3000

# Create an unprivileged system user and group for running the application.
RUN addgroup -S urlnest && adduser -S -G urlnest urlnest

# Copy production dependencies, compiled backend, SQL migrations, and built frontend assets.
COPY --from=builder --chown=urlnest:urlnest /app/deploy/node_modules ./node_modules
COPY --from=builder --chown=urlnest:urlnest /app/deploy/package.json ./package.json
COPY --from=builder --chown=urlnest:urlnest /app/backend/dist ./dist
COPY --from=builder --chown=urlnest:urlnest /app/backend/drizzle ./drizzle
COPY --from=builder --chown=urlnest:urlnest /app/frontend/dist ./public

USER urlnest

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --retries=6 --start-period=30s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.APP_PORT || 3000) + '/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/supervisor.js"]
