const path = require("node:path")
const { createRequire } = require("node:module")
const { X509Certificate } = require("node:crypto")

// Inspect the real Medusa -> Knex -> pg options without opening a connection.
async function inspectDatabaseConfig(config, modulesSdkUtils) {
  const knex = modulesSdkUtils.createPgConnection({
    clientUrl: config.databaseUrl,
    driverOptions: config.databaseDriverOptions,
    pool: { min: 0, max: 1 },
  })
  try {
    const client = new knex.client.driver.Client(knex.client.connectionSettings)
    const ssl = client.connectionParameters.ssl
    if (!ssl || ssl.rejectUnauthorized !== true || ssl.checkServerIdentity !== undefined) {
      throw new Error("PostgreSQL must verify the certificate chain and hostname")
    }
    const expectedCa = config.databaseDriverOptions?.connection?.ssl?.ca
    if (ssl.ca !== expectedCa) throw new Error("DATABASE_URL replaced the configured PostgreSQL CA")
    const certificates = ssl.ca?.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) || []
    return {
      configurationOnly: true,
      connectionAttempted: false,
      host: client.connectionParameters.host,
      port: client.connectionParameters.port,
      rejectUnauthorized: true,
      hostnameVerification: "Node/pg default",
      customCaCount: certificates.length,
      caCertificates: certificates.map((pem) => {
        const certificate = new X509Certificate(pem)
        return { fingerprint256: certificate.fingerprint256, validFrom: certificate.validFrom, validTo: certificate.validTo }
      }),
      workerMode: config.workerMode,
    }
  } finally {
    await knex.destroy()
  }
}

async function main(env = process.env) {
  const appDir = path.resolve(env.MEDUSA_APP_DIR || "/app/apps/backend")
  const appRequire = createRequire(path.join(appDir, "package.json"))
  const config = appRequire(path.join(appDir, "medusa-config.js")).projectConfig
  const { ModulesSdkUtils } = appRequire("@medusajs/framework/utils")
  const report = await inspectDatabaseConfig(config, ModulesSdkUtils)
  // Allowlisted fields only: never log the URL, credentials or PEM contents.
  console.info(JSON.stringify(report, null, 2))
  return report
}

if (require.main === module) {
  main().catch(() => {
    console.error("PostgreSQL configuration check failed. Check compiled config, APP_DB_TLS_* and DATABASE_URL; no connection was opened.")
    process.exitCode = 1
  })
}

module.exports = { inspectDatabaseConfig, main }
