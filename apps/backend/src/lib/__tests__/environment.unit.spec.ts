import { readEnvironment } from "../environment"
import { rootCertificates } from "node:tls"
import { mkdtempSync, writeFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { ModulesSdkUtils, mikroOrmCreateConnection } from "@medusajs/framework/utils"

const caPem = rootCertificates[0].trim()

const local = () => ({
  NODE_ENV: "development",
  DATABASE_URL: "postgres://local:unused@localhost:5432/medusa",
  JWT_SECRET: "j".repeat(64),
  COOKIE_SECRET: "c".repeat(64),
  STORE_CORS: "http://localhost:8000",
  ADMIN_CORS: "http://localhost:9000",
  AUTH_CORS: "http://localhost:8000,http://localhost:9000",
  REDIS_URL: "redis://localhost:6379",
  CACHE_REDIS_URL: "redis://localhost:6379",
  EVENTS_REDIS_URL: "redis://localhost:6379",
  WE_REDIS_URL: "redis://localhost:6379",
  LOCKING_REDIS_URL: "redis://localhost:6379",
})

const production = () => ({
  ...local(),
  NODE_ENV: "production",
  APP_PUBLIC_URL: "https://admin.example.com",
  MEDUSA_WORKER_MODE: "server",
  DATABASE_URL: "postgres://local:unused@database.example.com:5432/medusa",
  STORE_CORS: "https://shop.example.com",
  ADMIN_CORS: "https://admin.example.com",
  AUTH_CORS: "https://shop.example.com,https://admin.example.com",
  ...Object.fromEntries(
    ["REDIS_URL", "CACHE_REDIS_URL", "EVENTS_REDIS_URL", "WE_REDIS_URL", "LOCKING_REDIS_URL"]
      .map((name) => [name, "rediss://redis.example.com:6379"])
  ),
})

describe("environment security boundaries", () => {
  it("accepts local resources with bounded pools", () => {
    expect(readEnvironment(local()).databaseDriverOptions.pool).toEqual({ min: 0, max: 5 })
  })
  it("requires explicit remote-development consent and verified TLS", () => {
    const env = { ...local(), DATABASE_URL: production().DATABASE_URL }
    expect(() => readEnvironment(env)).toThrow("APP_ALLOW_REMOTE_DATABASE")
    expect(() => readEnvironment({ ...env, APP_ALLOW_REMOTE_DATABASE: "true" })).toThrow("verified TLS")
  })
  it("enforces verification for production databases", () => {
    expect(readEnvironment(production()).databaseDriverOptions.connection.ssl).toEqual({ rejectUnauthorized: true })
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_ENABLED: "false" })).toThrow("verified TLS")
  })
  it("rejects URL parameters that can override the verified TLS policy", () => {
    expect(() => readEnvironment({ ...production(), DATABASE_URL: `${production().DATABASE_URL}?sslmode=no-verify` })).toThrow("APP_DB_TLS")
  })
  it.each(["*", "https://*.example.com", "https://shop.example.com/path", "http://localhost:8000"])(
    "rejects unsafe production origin %s", (origin) => {
      expect(() => readEnvironment({ ...production(), STORE_CORS: origin })).toThrow()
    }
  )
  it.each(["", "too-short"])("rejects missing/weak secrets", (secret) => {
    expect(() => readEnvironment({ ...local(), JWT_SECRET: secret })).toThrow("JWT_SECRET")
  })
  it("rejects shared secrets", () => {
    expect(() => readEnvironment({ ...local(), COOKIE_SECRET: local().JWT_SECRET })).toThrow("must differ")
  })
  it("rejects insecure Redis and shared worker mode in production", () => {
    expect(() => readEnvironment({ ...production(), REDIS_URL: "redis://localhost:6379" })).toThrow("TLS")
    expect(() => readEnvironment({ ...production(), MEDUSA_WORKER_MODE: "shared" })).toThrow("separate")
  })
  it("disables Admin for a worker", () => {
    expect(readEnvironment({ ...production(), MEDUSA_WORKER_MODE: "worker" }).disableAdmin).toBe(true)
  })
  it.each(["0", "21", "-1", "NaN"])("rejects invalid pool maximum %s", (max) => {
    expect(() => readEnvironment({ ...local(), APP_DB_POOL_MAX: max })).toThrow()
  })
  it("does not expose credentials in URL parsing errors", () => {
    expect(() => readEnvironment({ ...local(), DATABASE_URL: "password-sensitive" })).toThrow("DATABASE_URL must be a valid URL")
  })
  it("allows shared mode only for an explicit production demo", () => {
    expect(readEnvironment({ ...production(), APP_DEMO_MODE: "true", MEDUSA_WORKER_MODE: "shared" }).workerMode).toBe("shared")
  })
  it("uses REDIS_URL for every module when overrides are absent", () => {
    const env = production() as Record<string, string>
    for (const key of ["CACHE_REDIS_URL", "EVENTS_REDIS_URL", "WE_REDIS_URL", "LOCKING_REDIS_URL"]) delete env[key]
    const config = readEnvironment(env)
    expect([config.cacheRedisUrl, config.eventsRedisUrl, config.workflowRedisUrl, config.lockingRedisUrl])
      .toEqual(Array(4).fill(env.REDIS_URL))
  })
  it("accepts authenticated private Redis in the explicit demo exception", () => {
    const config = readEnvironment({ ...production(), APP_DEMO_MODE: "true", APP_REDIS_ALLOW_PRIVATE_PLAINTEXT: "true", REDIS_URL: "redis://:test-password@redis-garpe:6379/0" })
    expect(config.redisUrl).toContain("redis-garpe")
  })
  it.each(["redis://:test@public.example.com:6379", "redis://:test@8.8.8.8:6379", "redis://redis-garpe:6379"])(
    "rejects public or unauthenticated Redis even in demo", (redisUrl) => {
      expect(() => readEnvironment({ ...production(), APP_DEMO_MODE: "true", APP_REDIS_ALLOW_PRIVATE_PLAINTEXT: "true", REDIS_URL: redisUrl })).toThrow("TLS")
    }
  )
  it("rejects the private Redis exception outside demo", () => {
    expect(() => readEnvironment({ ...production(), APP_REDIS_ALLOW_PRIVATE_PLAINTEXT: "true" })).toThrow("APP_DEMO_MODE")
  })
  it.each(["require", "verify-ca", "verify-full"])("normalizes sslmode=%s while retaining certificate verification", (mode) => {
    const config = readEnvironment({ ...production(), DATABASE_URL: `${production().DATABASE_URL}?sslmode=${mode}` })
    expect(config.databaseUrl).not.toContain("sslmode")
    expect(config.databaseDriverOptions.connection.ssl).toEqual({ rejectUnauthorized: true })
  })
  it("does not weaken database TLS in demo", () => {
    expect(() => readEnvironment({ ...production(), APP_DEMO_MODE: "true", APP_DB_TLS_ENABLED: "false" })).toThrow("TLS")
  })
  it("supports inline CA and rejects conflicting CA sources", () => {
    const ca = caPem.replace(/\n/g, "\\n")
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA: ca })
    expect(config.databaseDriverOptions.connection.ssl).toEqual({ rejectUnauthorized: true, ca: ca.replace(/\\n/g, "\n") })
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_CA: ca, APP_DB_TLS_CA_PATH: "unused.pem" })).toThrow("not both")
  })
  it.each([caPem, caPem.replace(/\n/g, "\r\n"), caPem.replace(/\n/g, "\\r\\n")])("normalizes multiline CA certificates", (ca) => {
    expect(readEnvironment({ ...production(), APP_DB_TLS_CA: `  ${ca}  ` }).databaseDriverOptions.connection.ssl)
      .toEqual({ rejectUnauthorized: true, ca: caPem })
  })
  it("supports a PEM bundle and a mounted CA file", () => {
    const directory = mkdtempSync(join(tmpdir(), "medusa-ca-"))
    try {
      const path = join(directory, "ca.pem")
      const ca = `${caPem}\n${rootCertificates[1].trim()}`
      writeFileSync(path, ca)
      expect(readEnvironment({ ...production(), APP_DB_TLS_CA_PATH: path, APP_DB_TLS_CA: "  " }).databaseDriverOptions.connection.ssl)
        .toEqual({ rejectUnauthorized: true, ca })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
  it.each(["not-a-certificate", "-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----", `${caPem}\nPRIVATE KEY`])("rejects invalid CA without exposing its contents", (ca) => {
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_CA: ca }))
      .toThrow("must provide readable PEM certificates")
  })
  it("rejects unreadable CA files and CA configured with TLS disabled", () => {
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_CA_PATH: "missing-ca.pem" })).toThrow("readable PEM")
    expect(() => readEnvironment({ ...local(), APP_DB_TLS_CA: caPem })).toThrow("APP_DB_TLS_ENABLED=true")
  })
  it.each(["true", " true "])("accepts explicit TLS flag %s", (value) => {
    expect(readEnvironment({ ...local(), APP_DB_TLS_ENABLED: value }).databaseDriverOptions.connection.ssl)
      .toEqual({ rejectUnauthorized: true })
  })
  it.each(["1", "TRUE", "yes"])("rejects ambiguous TLS flag %s", (value) => {
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_ENABLED: value })).toThrow("true or false")
  })
  it.each(["sslmode=require&sslmode=disable", "sslmode=require&sslrootcert=untrusted.pem", "ssl=false", "sslcert=client.pem", "sslkey=client.key"])("rejects conflicting URL configuration %s", (query) => {
    expect(() => readEnvironment({ ...production(), DATABASE_URL: `${production().DATABASE_URL}?${query}` })).toThrow("APP_DB_TLS")
  })
  it.each(["require", "verify-ca", "verify-full"])("preserves the CA through Medusa, Knex and pg with sslmode=%s without connecting", async (mode) => {
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA: caPem,
      DATABASE_URL: `${production().DATABASE_URL}?sslmode=${mode}&application_name=medusa-tls-test` })
    const knex = ModulesSdkUtils.createPgConnection({
      clientUrl: config.databaseUrl,
      driverOptions: config.databaseDriverOptions,
      pool: { min: 0, max: 1 },
    })
    try {
      const client = new knex.client.driver.Client(knex.client.connectionSettings)
      expect(client.connectionParameters.ssl).toEqual({ rejectUnauthorized: true, ca: caPem })
      expect(client.connectionParameters.ssl.checkServerIdentity).toBeUndefined()
      expect(client.connectionParameters.application_name).toBe("medusa-tls-test")
      expect(client.connectionParameters.host).toBe("database.example.com")
    } finally {
      await knex.destroy()
    }
  })
  it("keeps local PostgreSQL without TLS when no CA is configured", () => {
    expect(readEnvironment({ ...local(), APP_DB_TLS_ENABLED: "false", APP_DB_TLS_CA: " " }).databaseDriverOptions.connection.ssl).toBe(false)
  })
  it.each([caPem, caPem.replace(/\n/g, "\r\n"), caPem.replace(/\n/g, "\\n"), caPem.replace(/\n/g, "\\r\\n")])("decodes Base64 and normalizes PEM line endings", (pem) => {
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA_BASE64: Buffer.from(pem).toString("base64") })
    expect(config.databaseDriverOptions.connection.ssl).toEqual({ rejectUnauthorized: true, ca: caPem })
    expect(config.databaseTlsDiagnostics.source).toBe("base64")
    expect(config.databaseTlsDiagnostics.customCaCount).toBe(1)
    expect(JSON.stringify(config.databaseTlsDiagnostics)).not.toContain("BEGIN CERTIFICATE")
  })
  it("accepts wrapped Base64 bundles and whitespace-only unused sources", () => {
    const pem = `${caPem}\n${rootCertificates[1].trim()}`
    const base64 = Buffer.from(pem).toString("base64").match(/.{1,64}/g)!.join("\r\n")
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA_BASE64: base64, APP_DB_TLS_CA: " ", APP_DB_TLS_CA_PATH: " " })
    expect(config.databaseDriverOptions.connection.ssl).toEqual({ rejectUnauthorized: true, ca: pem })
    expect(config.databaseTlsDiagnostics.customCaCount).toBe(2)
  })
  it.each(["!invalid!", "YWJj=", "Zh==", Buffer.from("not a PEM").toString("base64"), Buffer.from("-----BEGIN CERTIFICATE-----\nbad\n-----END CERTIFICATE-----").toString("base64")])("rejects invalid Base64 or decoded certificates", (value) => {
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_CA_BASE64: value })).toThrow("source=base64")
  })
  it.each([{ APP_DB_TLS_CA: caPem }, { APP_DB_TLS_CA_PATH: "unused.pem" }, { APP_DB_TLS_CA: caPem, APP_DB_TLS_CA_PATH: "unused.pem" }])("rejects Base64 combined with another CA source", (other) => {
    expect(() => readEnvironment({ ...production(), ...other, APP_DB_TLS_CA_BASE64: Buffer.from(caPem).toString("base64") })).toThrow("only one CA source")
  })
  it("passes a decoded Base64 CA through the real Medusa/Knex/pg configuration", async () => {
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA_BASE64: Buffer.from(caPem).toString("base64"),
      DATABASE_URL: `${production().DATABASE_URL}?sslmode=verify-full` })
    const knex = ModulesSdkUtils.createPgConnection({ clientUrl: config.databaseUrl, driverOptions: config.databaseDriverOptions, pool: { min: 0, max: 1 } })
    try {
      const client = new knex.client.driver.Client(knex.client.connectionSettings)
      expect(client.connectionParameters.ssl).toEqual({ rejectUnauthorized: true, ca: caPem })
      expect(client.connectionParameters.ssl.checkServerIdentity).toBeUndefined()
    } finally { await knex.destroy() }
  })
  it("preserves verified TLS in the separate dispatcher pool", async () => {
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA_BASE64: Buffer.from(caPem).toString("base64") })
    const knex = ModulesSdkUtils.createDispatcherPool({ projectConfig: config }, undefined)
    expect(knex).toBeDefined()
    try {
      const client = new knex!.client.driver.Client(knex!.client.connectionSettings)
      expect(client.connectionParameters.ssl).toEqual({ rejectUnauthorized: true, ca: caPem })
    } finally { await knex?.destroy() }
  })
  it.each([false, true])("preserves the CA in MikroORM module/migration configuration (shared=%s), without connecting", async (shared) => {
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA_BASE64: Buffer.from(caPem).toString("base64") })
    const database = ModulesSdkUtils.loadDatabaseConfig("product", { database: {
      clientUrl: config.databaseUrl, driverOptions: config.databaseDriverOptions, pool: { min: 0, max: 1 },
    } })
    const knex = shared ? ModulesSdkUtils.createPgConnection({ ...database, pool: { min: 0, max: 1 } }) : undefined
    const orm = await mikroOrmCreateConnection({ ...database, connection: knex, pool: { min: 0, max: 1 } }, [], ".cache/unused-migrations")
    try {
      const connection = orm.em.getConnection().getKnex()
      const client = new connection.client.driver.Client(connection.client.connectionSettings)
      expect(client.connectionParameters.ssl).toEqual({ rejectUnauthorized: true, ca: caPem })
    } finally {
      await orm.close(true)
      await knex?.destroy()
    }
  })
  it("requires an HTTPS public origin for production assets", () => {
    expect(() => readEnvironment({ ...production(), APP_PUBLIC_URL: "http://admin.example.com" })).toThrow("APP_PUBLIC_URL")
  })
})
