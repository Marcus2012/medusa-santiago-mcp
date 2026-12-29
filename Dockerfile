# syntax=docker/dockerfile:1
FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base
WORKDIR /app
ENV npm_config_cache=/tmp/npm-cache \
    npm_config_update_notifier=false \
    MEDUSA_DISABLE_TELEMETRY=true \
    TURBO_TELEMETRY_DISABLED=1
RUN npm install --global npm@11.13.0 --no-audit --no-fund

FROM base AS build
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
RUN npm ci --no-audit --no-fund
COPY apps/backend ./apps/backend
COPY scripts ./scripts
COPY eslint.config.ts ./
# Uses non-secret build placeholders. Never runs setup, seed or migrations.
RUN node scripts/build-production.cjs

FROM base AS runtime-dependencies
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
# Retain the real npm workspace layout and lockfile, including nested packages.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && mkdir -p /app/apps/backend/node_modules

FROM base AS runtime
ENV NODE_ENV=production PORT=9000
COPY --from=runtime-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=runtime-dependencies --chown=node:node /app/apps/backend/node_modules ./apps/backend/node_modules
COPY --from=build --chown=node:node /app/apps/backend/.medusa/server ./apps/backend
COPY --chown=node:node infra/docker/runtime.cjs infra/docker/runtime-options.cjs infra/docker/migrate.cjs infra/docker/preflight.cjs infra/docker/healthcheck.cjs ./ops/
# Node's public trust store is built in. Railway's private CA is supplied only
# at runtime via APP_DB_TLS_CA, APP_DB_TLS_CA_BASE64 or a mounted
# APP_DB_TLS_CA_PATH, never baked in.
COPY --chown=node:node infra/docker/db-config-check.cjs ./ops/
COPY --chown=node:node infra/docker/db-diagnose.cjs ./ops/
RUN mkdir -p /app/apps/backend/static /app/.cache /tmp/medusa-config \
    && chown -R node:node /app/apps/backend/static /app/.cache /tmp/medusa-config
ENV XDG_CONFIG_HOME=/tmp/medusa-config XDG_CACHE_HOME=/app/.cache
WORKDIR /app/apps/backend
USER node
EXPOSE 9000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=5 \
  CMD ["node", "/app/ops/healthcheck.cjs"]
ENTRYPOINT ["node", "/app/ops/runtime.cjs"]
CMD ["start"]
