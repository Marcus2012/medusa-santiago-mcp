const fs = require("node:fs")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const { parseEnv } = require("node:util")
const { root } = require("./local-runtime.cjs")

function verify() {
  const git = spawnSync("git", ["-c", "core.excludesFile=.gitignore", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024,
  })
  if (git.status !== 0) throw new Error("Unable to enumerate Git release candidates")
  const files = [...new Set(git.stdout.split("\0").filter(Boolean))]
  const allowed = new Set([".env.example", ".env.coolify.example"])
  const secrets = []
  for (const name of ["apps/backend/.env", "apps/backend/.env.test"]) {
    const target = path.join(root, name)
    if (!fs.existsSync(target)) continue
    const env = parseEnv(fs.readFileSync(target, "utf8"))
    for (const [key, value] of Object.entries(env)) {
      if (value.length >= 12 && /SECRET|PASSWORD|TOKEN/.test(key)) secrets.push(value)
      if (/DATABASE_URL|REDIS_URL/.test(key) && value) {
        try {
          const password = decodeURIComponent(new URL(value).password)
          if (password.length >= 12) secrets.push(password)
        } catch { throw new Error("Cannot safely inspect a local connection URL") }
      }
    }
  }
  for (const file of files) {
    const parts = file.replaceAll("\\", "/").split("/")
    const base = parts.at(-1)
    if ((base.startsWith(".env") && !allowed.has(base)) ||
        parts.some((part) => [".local", ".cache", ".scaffold", "node_modules", ".medusa"].includes(part)) ||
        /\.(?:pem|key|p12|dump)$/i.test(base)) throw new Error(`Private file is a Git release candidate: ${file}`)
    const buffer = fs.readFileSync(path.join(root, file))
    const content = buffer.toString("utf8")
    if (secrets.some((value) => content.includes(value))) throw new Error(`Local secret leaked into release candidate: ${file}`)
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content)) throw new Error(`Private key found in ${file}`)
    if (allowed.has(base)) {
      const template = parseEnv(content)
      for (const [key, value] of Object.entries(template)) {
        if (/SECRET|TOKEN|PASSWORD|DATABASE_URL|REDIS_URL/.test(key) && value) throw new Error(`Nonempty secret field in template ${file}`)
      }
      if (base === ".env.coolify.example") {
        for (const name of ["APP_PUBLIC_URL", "STORE_CORS", "ADMIN_CORS", "AUTH_CORS"]) {
          for (const origin of (template[name] || "").split(",")) {
            let parsed
            try { parsed = new URL(origin) } catch { throw new Error(`Invalid public origin ${name} in ${file}`) }
            if (parsed.protocol !== "https:" || parsed.origin !== origin || origin.includes("*")) {
              throw new Error(`Use an exact HTTPS origin without paths for ${name} in ${file}`)
            }
          }
        }
      }
    }
  }
  console.log(`PASS: ${files.length} Git candidates; no real .env, private keys or known local secrets. Git history/remote state require a separate review.`)
  return files
}

if (require.main === module) {
  try { verify() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
module.exports = { verify }
