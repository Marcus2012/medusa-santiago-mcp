const path = require("node:path")
const fs = require("node:fs")
const http = require("node:http")
const { createRequire } = require("node:module")
const { spawn } = require("node:child_process")
const { assertApproval, portNumber } = require("./runtime-options.cjs")
const { migrate } = require("./migrate.cjs")
const { preflight } = require("./preflight.cjs")

function maintenanceServer(port, host = "0.0.0.0") {
  const server = http.createServer((request, response) => {
    // This probe means the maintenance container is available for operator work.
    // /health remains 503 until the actual Medusa process is started.
    if (request.url === "/maintenance/ready") {
      response.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" })
      response.end("MAINTENANCE")
    } else {
      response.writeHead(503, { "Content-Type": "text/plain", "Retry-After": "60", "Cache-Control": "no-store" })
      response.end("Service temporarily unavailable")
    }
  })
  server.listen(port, host)
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => server.close())
  console.info("Maintenance container ready. Medusa is stopped; no migrations run automatically.")
  return server
}

async function main(args = process.argv.slice(2), env = process.env) {
  const [action = "start", ...options] = args
  if (!["start", "migrate", "invite", "preflight"].includes(action)) throw new Error("Allowed actions: start, preflight, migrate, invite")
  if (action !== "start") assertApproval(action, options, env)
  else if (options.length) throw new Error("Start accepts no operation options")
  const port = portNumber(env.PORT)
  if (action === "start" && env.APP_MAINTENANCE_MODE === "true") {
    maintenanceServer(port)
    return
  }
  if (env.APP_MAINTENANCE_MODE && !["true", "false"].includes(env.APP_MAINTENANCE_MODE)) {
    throw new Error("APP_MAINTENANCE_MODE must be true or false")
  }
  const appDir = path.resolve(env.MEDUSA_APP_DIR || "/app/apps/backend")
  if (!fs.existsSync(path.join(appDir, "medusa-config.js"))) throw new Error("Compiled Medusa application is missing")
  const appRequire = createRequire(path.join(appDir, "package.json"))
  const cli = path.join(path.dirname(appRequire.resolve("@medusajs/cli/package.json")), "cli.js")
  const runCli = (cliArgs, lockClient) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...cliArgs], { cwd: appDir, env, stdio: "inherit" })
    let lostLock = false
    const lost = () => { lostLock = true; child.kill("SIGTERM") }
    const terminate = () => child.kill("SIGTERM")
    const interrupt = () => child.kill("SIGINT")
    process.once("SIGTERM", terminate)
    process.once("SIGINT", interrupt)
    lockClient?.on("error", lost)
    const clean = () => {
      process.removeListener("SIGTERM", terminate)
      process.removeListener("SIGINT", interrupt)
      lockClient?.removeListener("error", lost)
    }
    child.once("error", () => { clean(); reject(new Error("Unable to start Medusa CLI")) })
    child.once("exit", (code, signal) => {
      clean()
      resolve(lostLock || signal ? 1 : code ?? 1)
    })
  })
  if (action === "preflight") {
    const { Client } = appRequire("@medusajs/framework/pg")
    const frameworkRequire = createRequire(appRequire.resolve("@medusajs/framework"))
    const { createClient } = frameworkRequire("redis")
    await preflight({
      config: appRequire(path.join(appDir, "medusa-config.js")).projectConfig, env,
      createPgClient: (config) => new Client(config), createRedisClient: createClient,
    })
  } else if (action === "migrate") {
    const { Client } = appRequire("@medusajs/framework/pg")
    process.exitCode = await migrate({
      args: options, env,
      loadConfig: () => appRequire(path.join(appDir, "medusa-config.js")).projectConfig,
      createClient: (config) => new Client(config), runCli,
    })
  } else if (action === "invite") {
    const approved = assertApproval(action, options, env)
    process.exitCode = await runCli(["user", "--email", approved["--email"], "--invite"])
  } else {
    process.exitCode = await runCli(["start", "--host", "0.0.0.0", "--port", String(port)])
  }
}

if (require.main === module) {
  main().catch((error) => {
    // Operational errors created above contain no credentials. Database/library
    // errors can include connection data; do not dump those into deployment logs.
    console.error(error.code ? `Operation failed (${error.code})` : error.message?.replace(/postgres(?:ql)?:\/\/\S+/gi, "[database URL redacted]"))
    process.exitCode = 1
  })
}

module.exports = { main, maintenanceServer }
