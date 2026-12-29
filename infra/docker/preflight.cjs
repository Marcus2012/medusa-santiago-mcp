async function preflight({ config, env, createPgClient, createRedisClient }) {
  const pg = createPgClient({
    connectionString: config.databaseUrl,
    ssl: config.databaseDriverOptions?.connection?.ssl,
    connectionTimeoutMillis: 15_000,
    application_name: "medusa-readonly-preflight",
  })
  const redis = createRedisClient({ url: env.REDIS_URL, socket: { reconnectStrategy: false, connectTimeout: 10_000 } })
  pg.on?.("error", () => {})
  redis.on?.("error", () => {})
  try {
    await pg.connect()
    const tls = await pg.query("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()")
    if (tls.rows[0]?.ssl !== true) throw new Error("PostgreSQL session is not using TLS")
    await redis.connect()
    if (await redis.ping() !== "PONG") throw new Error("Redis PING did not succeed")
    console.info("Preflight passed: verified PostgreSQL TLS and authenticated Redis PING. No migrations executed.")
  } finally {
    try { if (redis.isOpen) await redis.quit() } finally { await pg.end() }
  }
}
module.exports = { preflight }
