import { loadEnv, defineConfig } from "@medusajs/framework/utils"
import { readEnvironment } from "./src/lib/environment"
import { join } from "node:path"

loadEnv(process.env.NODE_ENV || "development", process.cwd())

const env = readEnvironment(process.env)

if (process.env.NODE_ENV === "production") {
  // Allowlisted diagnostics only; no URL, credentials, PEM, Base64 or file path.
  console.info("PostgreSQL TLS configuration:", JSON.stringify(env.databaseTlsDiagnostics))
}

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: env.databaseUrl,
    // Medusa 2.25.6 forwards connection.ssl to Knex/pg; APP_DB_TLS_CA* is read
    // by readEnvironment, which also removes conflicting URL sslmode options.
    databaseDriverOptions: env.databaseDriverOptions,
    redisUrl: env.redisUrl,
    workerMode: env.workerMode,
    http: env.http,
  },
  admin: { disable: env.disableAdmin, path: "/app" },
  modules: [
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [{
          resolve: "@medusajs/medusa/file-local",
          id: "local",
          options: {
            upload_dir: join(process.cwd(), "static"),
            backend_url: `${env.publicUrl}/static`,
          },
        }],
      },
    },
    {
      resolve: "@medusajs/medusa/caching",
      options: {
        providers: [{
          resolve: "@medusajs/caching-redis",
          id: "caching-redis",
          is_default: true,
          options: { redisUrl: env.cacheRedisUrl },
        }],
      },
    },
    {
      resolve: "@medusajs/medusa/event-bus-redis",
      options: {
        redisUrl: env.eventsRedisUrl,
        jobOptions: { attempts: 3, backoff: { type: "exponential", delay: 1000 } },
      },
    },
    {
      resolve: "@medusajs/medusa/workflow-engine-redis",
      options: { redis: { redisUrl: env.workflowRedisUrl } },
    },
    {
      resolve: "@medusajs/medusa/locking",
      options: {
        providers: [{
          resolve: "@medusajs/medusa/locking-redis",
          id: "locking-redis",
          is_default: true,
          options: { redisUrl: env.lockingRedisUrl },
        }],
      },
    },
  ],
})
