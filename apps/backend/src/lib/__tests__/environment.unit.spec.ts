import { readEnvironment } from "../environment"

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
    const ca = "-----BEGIN CERTIFICATE-----\\nfixture\\n-----END CERTIFICATE-----"
    const config = readEnvironment({ ...production(), APP_DB_TLS_CA: ca })
    expect(config.databaseDriverOptions.connection.ssl).toEqual({ rejectUnauthorized: true, ca: ca.replace(/\\n/g, "\n") })
    expect(() => readEnvironment({ ...production(), APP_DB_TLS_CA: ca, APP_DB_TLS_CA_PATH: "unused.pem" })).toThrow("not both")
  })
  it("requires an HTTPS public origin for production assets", () => {
    expect(() => readEnvironment({ ...production(), APP_PUBLIC_URL: "http://admin.example.com" })).toThrow("APP_PUBLIC_URL")
  })
})
