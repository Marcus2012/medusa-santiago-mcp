const { assertApproval } = require("./runtime-options.cjs")

// Kept separate to test refusal, serialization and cleanup without any database.
async function migrate({ args, env, loadConfig, createClient, runCli }) {
  assertApproval("migrate", args, env)
  const config = loadConfig()
  const client = createClient({
    connectionString: config.databaseUrl,
    ssl: config.databaseDriverOptions?.connection?.ssl,
    application_name: "medusa-controlled-migration",
    connectionTimeoutMillis: 15_000,
  })
  const key = 731427900
  let locked = false
  try {
    await client.connect()
    const result = await client.query("SELECT pg_try_advisory_lock($1) AS locked", [key])
    locked = result.rows[0]?.locked === true
    if (!locked) throw new Error("Another controlled migration owns the database lock")
    return await runCli(["db:migrate"], client)
  } finally {
    try {
      if (locked) await client.query("SELECT pg_advisory_unlock($1)", [key])
    } finally {
      await client.end()
    }
  }
}

module.exports = { migrate }
