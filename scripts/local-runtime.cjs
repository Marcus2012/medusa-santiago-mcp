const fs = require("node:fs")
const path = require("node:path")

const root = path.resolve(__dirname, "..")
const backend = path.join(root, "apps", "backend")

function environment(extra = {}) {
  const temporary = path.join(root, ".cache", "tmp")
  fs.mkdirSync(temporary, { recursive: true })
  return {
    ...process.env,
    npm_config_cache: path.join(root, ".cache", "npm"),
    npm_config_update_notifier: "false",
    TEMP: temporary,
    TMP: temporary,
    XDG_CONFIG_HOME: path.join(root, ".cache", "config"),
    XDG_CACHE_HOME: path.join(root, ".cache"),
    SWC_NATIVE_BINDING_CACHE: path.join(root, ".cache", "swc"),
    MEDUSA_DISABLE_TELEMETRY: "true",
    TURBO_TELEMETRY_DISABLED: "1",
    ...extra,
  }
}

module.exports = { root, backend, environment }
