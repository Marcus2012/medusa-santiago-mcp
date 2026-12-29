function parseOptions(args) {
  const values = {}
  const names = new Set(["--expect-host", "--expect-database", "--backup-ref", "--email"])
  for (let index = 0; index < args.length; index++) {
    const name = args[index]
    if (name in values) throw new Error("Duplicate operation option")
    if (name === "--approve") values[name] = true
    else if (names.has(name) && args[index + 1] && !args[index + 1].startsWith("--")) {
      values[name] = args[++index]
    } else throw new Error("Unknown or incomplete operation option")
  }
  return values
}

function assertApproval(action, args, env) {
  const options = parseOptions(args)
  if (options["--approve"] !== true) throw new Error("Explicit --approve is required; no database connection was opened")
  let database
  try { database = new URL(env.DATABASE_URL) } catch { throw new Error("A valid DATABASE_URL is required") }
  if (!["postgres:", "postgresql:"].includes(database.protocol)) throw new Error("Invalid database protocol")
  if (!options["--expect-host"] || options["--expect-host"] !== database.hostname ||
      !options["--expect-database"] || options["--expect-database"] !== decodeURIComponent(database.pathname.slice(1))) {
    throw new Error("Expected host/database do not match DATABASE_URL; operation refused")
  }
  if (action === "migrate" && !options["--backup-ref"]?.trim()) {
    throw new Error("Migration requires --backup-ref for an existing verified backup")
  }
  if (action === "invite" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(options["--email"] || "")) {
    throw new Error("Invite requires --email")
  }
  return options
}

function portNumber(value = "9000") {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) throw new Error("Invalid PORT")
  return Number(value)
}

module.exports = { assertApproval, portNumber }
