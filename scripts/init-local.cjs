const fs = require("node:fs")
const path = require("node:path")
const { randomBytes } = require("node:crypto")
const { root, backend } = require("./local-runtime.cjs")

const local = path.join(root, ".local")
const target = path.join(backend, ".env")
const composeTarget = path.join(local, "compose.env")
if ([target, composeTarget, path.join(backend, ".env.test"), path.join(local, "redis.conf"), path.join(local, "redis-password")].some((file) => fs.existsSync(file))) {
  console.error("Local configuration already exists. No secrets were changed.")
  process.exit(1)
}
fs.mkdirSync(local, { recursive: true })
const password = randomBytes(32).toString("hex")
const redisPassword = randomBytes(32).toString("hex")
const values = {
  DATABASE_URL: `postgres://medusa:${password}@localhost:5432/medusa_santiago`,
  JWT_SECRET: randomBytes(48).toString("hex"),
  COOKIE_SECRET: randomBytes(48).toString("hex"),
  ...Object.fromEntries(
    ["REDIS_URL", "CACHE_REDIS_URL", "EVENTS_REDIS_URL", "WE_REDIS_URL", "LOCKING_REDIS_URL"]
      .map((name) => [name, `redis://:${redisPassword}@localhost:6379`])
  ),
}
const example = fs.readFileSync(path.join(root, ".env.example"), "utf8")
const content = example.replace(/^([A-Z][A-Z0-9_]*)=(.*)$/gm,
  (line, name) => name in values ? `${name}=${values[name]}` : line)
fs.writeFileSync(target, content, { flag: "wx", mode: 0o600 })
fs.writeFileSync(composeTarget, `POSTGRES_DB=medusa_santiago\nPOSTGRES_USER=medusa\nPOSTGRES_PASSWORD=${password}\nREDIS_PASSWORD=${redisPassword}\n`, { flag: "wx", mode: 0o600 })
fs.writeFileSync(path.join(local, "redis.conf"), [
  "bind 0.0.0.0", "protected-mode yes", "port 6379",
  `requirepass ${redisPassword}`, "appendonly yes", "appendfsync everysec",
  "maxmemory-policy noeviction", "dir /data", "",
].join("\n"), { flag: "wx", mode: 0o600 })
fs.writeFileSync(path.join(local, "redis-password"), redisPassword, { flag: "wx", mode: 0o600 })
const testValues = content.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=postgres://medusa:${password}@localhost:5432/medusa_santiago_test_http`)
  .replace(/^(\w*REDIS_URL)=.*$/gm, (_, name) => `${name}=redis://:${redisPassword}@localhost:6379/1`)
fs.writeFileSync(path.join(backend, ".env.test"), testValues +
  `\nDB_HOST=localhost\nDB_PORT=5432\nDB_USERNAME=medusa\nDB_PASSWORD=${password}\n`, { flag: "wx", mode: 0o600 })
console.log("Created local-only PostgreSQL/Redis and backend settings. Secret values were not printed.")
