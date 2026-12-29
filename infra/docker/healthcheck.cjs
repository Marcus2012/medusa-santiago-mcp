const http = require("node:http")
const { portNumber } = require("./runtime-options.cjs")

function healthcheck(env = process.env) {
  return new Promise((resolve) => {
    const request = http.get({
      hostname: "127.0.0.1",
      port: portNumber(env.PORT),
      path: env.APP_MAINTENANCE_MODE === "true" ? "/maintenance/ready" : "/health",
      timeout: 4000,
    }, (response) => { response.resume(); resolve(response.statusCode === 200 ? 0 : 1) })
    request.on("timeout", () => { request.destroy(); resolve(1) })
    request.on("error", () => resolve(1))
  })
}
if (require.main === module) {
  healthcheck().then((code) => { process.exitCode = code }).catch(() => { process.exitCode = 1 })
}
module.exports = { healthcheck }
