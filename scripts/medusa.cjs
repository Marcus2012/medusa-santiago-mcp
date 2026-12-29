const path = require("node:path")
const { spawn } = require("node:child_process")
const fs = require("node:fs")
const { parseEnv } = require("node:util")
const { root, backend, environment } = require("./local-runtime.cjs")

const [command, ...args] = process.argv.slice(2)
const allowed = ["develop", "build", "start", "lint", "db:migrate", "db:setup", "user", "exec"]
if (!allowed.includes(command)) throw new Error("Unsupported Medusa command")
if (command.startsWith("db:")) {
  const localFile = path.join(backend, ".env")
  const local = fs.existsSync(localFile) ? parseEnv(fs.readFileSync(localFile, "utf8")) : {}
  let database
  try {
    database = new URL(process.env.DATABASE_URL || local.DATABASE_URL || "")
  } catch {
    throw new Error("Local migrations require a valid DATABASE_URL")
  }
  if (!["localhost", "127.0.0.1", "[::1]", "postgres"].includes(database.hostname)) {
    throw new Error("Workspace migration commands are restricted to local databases; Railway production is excluded")
  }
}
const cli = path.join(path.dirname(require.resolve("@medusajs/cli/package.json", { paths: [root] })), "cli.js")
const child = spawn(process.execPath, [cli, command, ...args], {
  cwd: command === "start" ? path.join(backend, ".medusa", "server") : backend,
  stdio: "inherit",
  env: environment(),
})
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal))
}
child.on("error", (error) => { console.error(error.message); process.exitCode = 1 })
child.on("exit", (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0) })
