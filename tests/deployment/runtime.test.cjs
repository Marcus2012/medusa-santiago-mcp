const { test } = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")
const { once } = require("node:events")
const { assertApproval, portNumber } = require("../../infra/docker/runtime-options.cjs")
const { migrate } = require("../../infra/docker/migrate.cjs")
const { main, maintenanceServer } = require("../../infra/docker/runtime.cjs")
const { healthcheck } = require("../../infra/docker/healthcheck.cjs")
const { preflight } = require("../../infra/docker/preflight.cjs")

const env = { DATABASE_URL: "postgres://fixture:unused@railway.example.com:5432/garpe", PORT: "9000" }
const approved = ["--approve", "--expect-host", "railway.example.com", "--expect-database", "garpe", "--backup-ref", "verified-backup-reference"]

test("migrations require explicit approval before loading application or creating clients", async () => {
  let touched = false
  await assert.rejects(migrate({ args: [], env, loadConfig: () => { touched = true }, createClient: () => { touched = true } }), /--approve/)
  assert.equal(touched, false)
  await assert.rejects(main(["migrate"], env), /--approve/)
  await assert.rejects(main(["preflight"], env), /--approve/)
})

test("preflight only uses SSL session lookup and Redis PING, and closes resources", async () => {
  const events = []
  const config = { databaseUrl: env.DATABASE_URL, databaseDriverOptions: { connection: { ssl: { rejectUnauthorized: true } } } }
  await preflight({ config, env,
    createPgClient: (options) => {
      assert.deepEqual(options.ssl, { rejectUnauthorized: true })
      return { connect: async () => {}, query: async (sql) => { assert.equal(sql, "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()"); return { rows: [{ ssl: true }] } }, end: async () => events.push("pg closed") }
    },
    createRedisClient: () => ({ isOpen: true, connect: async () => {}, ping: async () => "PONG", quit: async () => events.push("redis closed") }),
  })
  assert.deepEqual(events, ["redis closed", "pg closed"])
})

test("preflight refuses plaintext PostgreSQL before connecting Redis", async () => {
  let redisConnected = false
  await assert.rejects(preflight({ config: { databaseUrl: env.DATABASE_URL }, env,
    createPgClient: () => ({ connect: async () => {}, query: async () => ({ rows: [{ ssl: false }] }), end: async () => {} }),
    createRedisClient: () => ({ isOpen: false, connect: async () => { redisConnected = true } }),
  }), /TLS/)
  assert.equal(redisConnected, false)
})

test("migration target and backup are mandatory and exact", () => {
  assert.throws(() => assertApproval("migrate", approved.map((value) => value === "garpe" ? "other" : value), env), /do not match/)
  assert.throws(() => assertApproval("migrate", approved.slice(0, -2), env), /backup/)
  assert.doesNotThrow(() => assertApproval("migrate", approved, env))
  assert.throws(() => assertApproval("migrate", [...approved, "--approve"], env), /Duplicate/)
  assert.throws(() => assertApproval("migrate", [...approved, "--unknown"], env), /Unknown/)
})

test("invite has its own explicit approval and uses an email instead of a password argument", () => {
  assert.throws(() => assertApproval("invite", [], env), /--approve/)
  assert.doesNotThrow(() => assertApproval("invite", [...approved, "--email", "admin@example.com"], env))
})

function fixture(ownsLock, code = 0) {
  const events = []
  const client = {
    connect: async () => events.push("connect"),
    query: async (sql) => {
      events.push(sql.includes("pg_try_advisory_lock") ? "lock" : "unlock")
      return { rows: [{ locked: ownsLock }] }
    },
    end: async () => events.push("end"),
  }
  return {
    events,
    options: {
      args: approved, env,
      loadConfig: () => ({ databaseUrl: env.DATABASE_URL, databaseDriverOptions: { connection: { ssl: { rejectUnauthorized: true } } } }),
      createClient: (config) => { assert.deepEqual(config.ssl, { rejectUnauthorized: true }); return client },
      runCli: async (args, lock) => { assert.deepEqual(args, ["db:migrate"]); assert.equal(lock, client); events.push("migrate"); return code },
    },
  }
}

test("concurrent controlled migrations refuse to run and close their client", async () => {
  const run = fixture(false)
  await assert.rejects(migrate(run.options), /Another controlled migration/)
  assert.deepEqual(run.events, ["connect", "lock", "end"])
})

test("migration lock survives until CLI completion and is released on nonzero exit", async () => {
  const run = fixture(true, 7)
  assert.equal(await migrate(run.options), 7)
  assert.deepEqual(run.events, ["connect", "lock", "migrate", "unlock", "end"])
})

test("migration releases the lock and connection on CLI error", async () => {
  const run = fixture(true)
  run.options.runCli = async () => { throw new Error("simulated failure") }
  await assert.rejects(migrate(run.options), /simulated/)
  assert.deepEqual(run.events, ["connect", "lock", "unlock", "end"])
})

test("port accepts 9000 and rejects malformed/out-of-range values", () => {
  assert.equal(portNumber(), 9000)
  for (const port of ["NaN", "0", "65536", "9000x"]) assert.throws(() => portNumber(port), /PORT/)
})

test("healthcheck accepts 200 and refuses 503 without curl or Docker", async () => {
  let code = 200
  const server = http.createServer((request, response) => { assert.equal(request.url, "/health"); response.writeHead(code); response.end() })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const settings = { PORT: String(server.address().port), APP_MAINTENANCE_MODE: "false" }
    assert.equal(await healthcheck(settings), 0)
    code = 503
    assert.equal(await healthcheck(settings), 1)
  } finally { await new Promise((resolve) => server.close(resolve)) }
})

test("maintenance probe reports operator readiness while Medusa /health remains unavailable", async () => {
  const server = maintenanceServer(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const settings = { PORT: String(server.address().port) }
    assert.equal(await healthcheck({ ...settings, APP_MAINTENANCE_MODE: "true" }), 0)
    assert.equal(await healthcheck(settings), 1)
  } finally { await new Promise((resolve) => server.close(resolve)) }
})
