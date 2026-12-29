const { spawnSync } = require("node:child_process")
const path = require("node:path")
const { root, environment } = require("./local-runtime.cjs")

// These public placeholders exist only in the builder process. No production
// credentials or database services are needed to compile the official Admin/API.
const result = spawnSync(process.execPath, [path.join(root, "scripts", "medusa.cjs"), "build"], {
  cwd: root,
  stdio: "inherit",
  env: environment({
    NODE_ENV: "production",
    DATABASE_URL: "postgres://build:build@127.0.0.1:1/medusa_build",
    JWT_SECRET: "build-only-jwt-placeholder-not-a-runtime-secret-0000000000",
    COOKIE_SECRET: "build-only-cookie-placeholder-not-a-runtime-secret-111111",
    REDIS_URL: "rediss://127.0.0.1:1",
    CACHE_REDIS_URL: "rediss://127.0.0.1:1",
    EVENTS_REDIS_URL: "rediss://127.0.0.1:1",
    WE_REDIS_URL: "rediss://127.0.0.1:1",
    LOCKING_REDIS_URL: "rediss://127.0.0.1:1",
    STORE_CORS: "https://build.example.invalid",
    ADMIN_CORS: "https://build.example.invalid",
    AUTH_CORS: "https://build.example.invalid",
    APP_PUBLIC_URL: "https://build.example.invalid",
    APP_DB_TLS_ENABLED: "true",
    APP_DB_TLS_CA: "",
    APP_DB_TLS_CA_BASE64: "",
    APP_DB_TLS_CA_PATH: "",
    APP_DB_POOL_MIN: "0",
    APP_DB_POOL_MAX: "5",
    APP_DEMO_MODE: "false",
    APP_REDIS_ALLOW_PRIVATE_PLAINTEXT: "false",
    MEDUSA_WORKER_MODE: "server",
    DISABLE_MEDUSA_ADMIN: "false",
  }),
})
if (result.error) console.error("Unable to run the Medusa production compiler")
process.exitCode = result.status ?? 1
