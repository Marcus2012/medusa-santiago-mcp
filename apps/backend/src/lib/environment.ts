import { readFileSync } from "node:fs"
import { X509Certificate } from "node:crypto"
import { MedusaError } from "@medusajs/framework/utils"

type Environment = Record<string, string | undefined>

function required(env: Environment, name: string): string {
  const value = env[name]?.trim()
  if (!value) throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `Missing environment variable: ${name}`)
  return value
}

function flag(env: Environment, name: string, fallback = false): boolean {
  const value = env[name]?.trim()
  if (value === undefined || value === "") return fallback
  if (value !== "true" && value !== "false") {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} must be true or false`)
  }
  return value === "true"
}

function integer(env: Environment, name: string, fallback: number): number {
  const raw = env[name] || String(fallback)
  if (!/^\d+$/.test(raw)) throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} must be an integer`)
  return Number(raw)
}

function loopback(host: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host)
}

function url(value: string, name: string, protocols: string[]): URL {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    // Never include a connection string in an error: it can contain credentials.
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} must be a valid URL`)
  }
  if (!protocols.includes(parsed.protocol) || !parsed.hostname) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} has an unsupported protocol or missing host`)
  }
  return parsed
}

function normalizePem(value: string): string {
  return value.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n").trim()
}

function databaseCa(env: Environment, tls: boolean) {
  const path = env.APP_DB_TLS_CA_PATH?.trim()
  const inline = env.APP_DB_TLS_CA?.trim()
  const base64 = env.APP_DB_TLS_CA_BASE64?.trim()
  if ([path, inline, base64].filter(Boolean).length > 1) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Set only one CA source: APP_DB_TLS_CA, APP_DB_TLS_CA_PATH or APP_DB_TLS_CA_BASE64, not both or multiple")
  }
  const source = path ? "file" : inline ? "inline" : base64 ? "base64" : "public-trust"
  if (source === "public-trust") return { ca: undefined, source, certificates: [] }
  if (!tls) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "APP_DB_TLS_CA requires APP_DB_TLS_ENABLED=true")
  }
  let reason = path ? "unreadable-file" : base64 ? "invalid-base64" : "invalid-pem"
  try {
    let raw = inline || ""
    if (path) raw = readFileSync(path, "utf8")
    if (base64) {
      const encoded = base64.replace(/[ \t\r\n]/g, "")
      // Buffer.from alone silently ignores malformed characters and padding.
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded) || !encoded) {
        throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Invalid Base64")
      }
      const decoded = Buffer.from(encoded, "base64")
      if (decoded.toString("base64") !== encoded) {
        throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Noncanonical Base64")
      }
      raw = decoded.toString("utf8")
    }
    reason = "invalid-pem"
    const ca = normalizePem(raw)
    const certificates = ca.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)
    if (!certificates?.length || ca.replace(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g, "").trim()) {
      throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Expected PEM certificates only")
    }
    const diagnostics = certificates.map((pem) => {
      const certificate = new X509Certificate(pem)
      return { fingerprint256: certificate.fingerprint256, validFrom: certificate.validFrom, validTo: certificate.validTo }
    })
    return { ca, source, certificates: diagnostics }
  } catch {
    // Do not expose certificate contents, file paths or underlying parser errors.
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT,
      `APP_DB_TLS_CA / APP_DB_TLS_CA_PATH / APP_DB_TLS_CA_BASE64 must provide readable PEM certificates (source=${source}, reason=${reason})`)
  }
}

export function readEnvironment(env: Environment) {
  const production = env.NODE_ENV === "production"
  const demo = flag(env, "APP_DEMO_MODE")
  let databaseUrl = required(env, "DATABASE_URL")
  const database = url(databaseUrl, "DATABASE_URL", ["postgres:", "postgresql:"])
  const tls = flag(env, "APP_DB_TLS_ENABLED", production)
  const sslParameters = [...database.searchParams.keys()].filter((key) => /^ssl/i.test(key))
  if (sslParameters.length) {
    // node-postgres URL SSL options can replace the explicit verified TLS object.
    // Accept common Railway URLs, but keep verification under our configuration.
    if (!tls || sslParameters.length !== 1 || sslParameters.some((key) => key !== "sslmode") ||
        !["require", "verify-ca", "verify-full"].includes(database.searchParams.get("sslmode") || "")) {
      throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Use verified APP_DB_TLS configuration; unsupported DATABASE_URL SSL options")
    }
    database.searchParams.delete("sslmode")
    databaseUrl = database.toString()
  }
  if (!loopback(database.hostname) && database.hostname !== "postgres") {
    if (!production && !flag(env, "APP_ALLOW_REMOTE_DATABASE")) {
      throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Remote development database requires APP_ALLOW_REMOTE_DATABASE=true")
    }
    if (!tls) throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Remote database requires verified TLS")
  }
  if (production && !tls) throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Production database requires verified TLS")

  const poolMin = integer(env, "APP_DB_POOL_MIN", 0)
  const poolMax = integer(env, "APP_DB_POOL_MAX", 5)
  if (poolMax < 1 || poolMax > 20 || poolMin > poolMax) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Invalid database pool bounds (max must be 1..20, min <= max)")
  }
  const secret = (name: string) => {
    const value = required(env, name)
    if (value.length < 32) throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} must contain at least 32 characters`)
    return value
  }
  const jwtSecret = secret("JWT_SECRET")
  const cookieSecret = secret("COOKIE_SECRET")
  if (jwtSecret === cookieSecret) throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "JWT_SECRET and COOKIE_SECRET must differ")

  const cors = (name: string) => {
    const value = required(env, name)
    for (const origin of value.split(",")) {
      const parsed = url(origin, name, ["http:", "https:"])
      if (parsed.origin !== origin || origin.includes("*")) {
        throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} requires exact origins without paths or wildcards`)
      }
      if (production && (parsed.protocol !== "https:" || loopback(parsed.hostname))) {
        throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} requires non-local HTTPS origins in production`)
      }
    }
    return value
  }

  const allowPrivateRedis = flag(env, "APP_REDIS_ALLOW_PRIVATE_PLAINTEXT")
  if (production && allowPrivateRedis && !demo) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Private plaintext Redis is restricted to APP_DEMO_MODE")
  }
  const redis = (name: string) => {
    const value = name === "REDIS_URL" ? required(env, name) : env[name]?.trim() || required(env, "REDIS_URL")
    const parsed = url(value, name, ["redis:", "rediss:"])
    if (production && parsed.protocol !== "rediss:") {
      const octets = parsed.hostname.split(".").map(Number)
      const privateIpv4 = octets.length === 4 && octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
        (octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
          (octets[0] === 192 && octets[1] === 168))
      const serviceName = /^[a-z0-9][a-z0-9-]*$/i.test(parsed.hostname)
      if (!allowPrivateRedis || !demo || !parsed.password ||
          !(privateIpv4 || serviceName || loopback(parsed.hostname))) {
        throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, `${name} requires TLS or an authenticated private demo Redis endpoint`)
      }
    }
    return value
  }
  const workerMode = env.MEDUSA_WORKER_MODE || "shared"
  if (workerMode !== "shared" && workerMode !== "server" && workerMode !== "worker") {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "MEDUSA_WORKER_MODE must be shared, server or worker")
  }
  if (production && workerMode === "shared" && !demo) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "Production requires separate server and worker modes unless APP_DEMO_MODE=true")
  }
  const { ca, source, certificates } = databaseCa(env, tls)
  const ssl = tls
    ? { rejectUnauthorized: true, ...(ca ? { ca } : {}) }
    : false
  const publicUrl = production ? required(env, "APP_PUBLIC_URL") : env.APP_PUBLIC_URL || "http://localhost:9000"
  const publicOrigin = url(publicUrl, "APP_PUBLIC_URL", production ? ["https:"] : ["http:", "https:"])
  if (publicOrigin.origin !== publicUrl || publicUrl.includes("*")) {
    throw new MedusaError(MedusaError.Types.INVALID_ARGUMENT, "APP_PUBLIC_URL must be an exact origin without trailing slash")
  }

  return {
    databaseUrl,
    databaseTlsDiagnostics: { enabled: tls, rejectUnauthorized: tls, source, customCaCount: certificates.length, certificates },
    databaseDriverOptions: { connection: { ssl }, pool: { min: poolMin, max: poolMax } },
    redisUrl: redis("REDIS_URL"),
    cacheRedisUrl: redis("CACHE_REDIS_URL"),
    eventsRedisUrl: redis("EVENTS_REDIS_URL"),
    workflowRedisUrl: redis("WE_REDIS_URL"),
    lockingRedisUrl: redis("LOCKING_REDIS_URL"),
    workerMode: workerMode as "shared" | "server" | "worker",
    publicUrl,
    disableAdmin: workerMode === "worker" || flag(env, "DISABLE_MEDUSA_ADMIN"),
    http: {
      storeCors: cors("STORE_CORS"),
      adminCors: cors("ADMIN_CORS"),
      authCors: cors("AUTH_CORS"),
      jwtSecret,
      cookieSecret,
    },
  }
}
