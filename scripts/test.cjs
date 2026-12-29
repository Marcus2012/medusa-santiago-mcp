const path = require("node:path")
const { spawnSync } = require("node:child_process")
const fs = require("node:fs")
const { parseEnv } = require("node:util")
const { root, backend, environment } = require("./local-runtime.cjs")

const [type = "unit", ...args] = process.argv.slice(2)
if (!["unit", "integration:http", "integration:modules"].includes(type)) {
  throw new Error("Unsupported test suite")
}
let testEnv = {}
if (type !== "unit") {
  const file = path.join(backend, ".env.test")
  if (!fs.existsSync(file)) throw new Error("Integration tests require a dedicated .env.test from local:init")
  testEnv = parseEnv(fs.readFileSync(file, "utf8"))
  const parse = (value) => {
    try { return new URL(value) } catch { throw new Error("Invalid test resource URL") }
  }
  const database = parse(testEnv.DATABASE_URL)
  const localHosts = ["localhost", "127.0.0.1", "[::1]", "postgres"]
  if (!localHosts.includes(database.hostname) || !localHosts.includes(testEnv.DB_HOST) ||
      database.pathname !== "/medusa_santiago_test_http") {
    throw new Error("Integration tests are restricted to the dedicated local test database")
  }
  for (const key of ["REDIS_URL", "CACHE_REDIS_URL", "EVENTS_REDIS_URL", "WE_REDIS_URL", "LOCKING_REDIS_URL"]) {
    const redis = parse(testEnv[key])
    if (![...localHosts, "redis"].includes(redis.hostname) || redis.pathname !== "/1") {
      throw new Error("Integration tests require isolated local Redis database 1")
    }
  }
}
const jest = path.join(path.dirname(require.resolve("jest/package.json", { paths: [root] })), "bin", "jest.js")
const result = spawnSync(process.execPath, ["--experimental-vm-modules", jest, "--runInBand", ...args], {
  cwd: backend,
  stdio: "inherit",
  env: environment({ ...testEnv, TEST_TYPE: type, NODE_ENV: "test" }),
})
if (result.error) console.error(result.error.message)
process.exitCode = result.status ?? 1
