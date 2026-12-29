const path = require("node:path")
const { createRequire } = require("node:module")
const { X509Certificate } = require("node:crypto")
const { checkServerIdentity } = require("node:tls")
const { assertApproval } = require("./runtime-options.cjs")

const knownCodes = new Set([
  "SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "ERR_TLS_CERT_ALTNAME_INVALID",
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "28P01", "28000", "3D000",
])
function safeCode(error) { return knownCodes.has(error?.code) ? error.code : "DIAGNOSTIC_FAILED" }

function certificateReport(stream, host) {
  if (!stream?.encrypted || stream.authorized !== true) throw new Error("TLS is not authorized")
  const peer = stream.getPeerCertificate(true)
  const identityError = checkServerIdentity(host, peer)
  if (identityError) throw identityError
  const chain = []
  const seen = new Set()
  let current = peer
  while (current?.raw && chain.length < 16) {
    const certificate = new X509Certificate(current.raw)
    if (seen.has(certificate.fingerprint256)) break
    seen.add(certificate.fingerprint256)
    const now = Date.now()
    if (now < Date.parse(certificate.validFrom) || now > Date.parse(certificate.validTo)) {
      throw Object.assign(new Error("Certificate is outside its validity period"), {
        code: now > Date.parse(certificate.validTo) ? "CERT_HAS_EXPIRED" : "CERT_NOT_YET_VALID",
      })
    }
    chain.push({
      subject: certificate.subject, issuer: certificate.issuer, subjectAltName: certificate.subjectAltName,
      validFrom: certificate.validFrom, validTo: certificate.validTo, fingerprint256: certificate.fingerprint256,
    })
    current = current.issuerCertificate
  }
  if (!chain.length) throw new Error("No peer certificate available")
  return { authorized: true, hostnameValidated: true, protocol: stream.getProtocol(), peerChain: chain }
}

async function diagnose({ config, Client }) {
  let client
  let stage = "configuration"
  try {
    const ssl = config.databaseDriverOptions?.connection?.ssl
    if (!ssl || ssl.rejectUnauthorized !== true || ssl.checkServerIdentity !== undefined) {
      throw new Error("Verified TLS configuration is required")
    }
    client = new Client({
      connectionString: config.databaseUrl, ssl,
      connectionTimeoutMillis: 15_000, query_timeout: 10_000, statement_timeout: 10_000,
      application_name: "medusa-readonly-tls-diagnostic",
    })
    client.on("error", () => {})
    const effective = client.connectionParameters.ssl
    if (effective?.rejectUnauthorized !== true || effective.ca !== ssl.ca || effective.checkServerIdentity !== undefined) {
      throw new Error("Connection URL replaced the verified TLS options")
    }
    stage = "connect"
    await client.connect()
    stage = "certificate"
    const tls = certificateReport(client.connection.stream, client.connectionParameters.host)
    stage = "select-1"
    const result = await client.query("SELECT 1")
    if (result.rows[0]?.["?column?"] !== 1) throw new Error("Unexpected SELECT 1 result")
    return { ok: true, select1: true, tls }
  } catch (error) {
    // Never propagate provider messages, query details, URLs, credentials or PEM.
    throw Object.assign(new Error("PostgreSQL TLS diagnostic failed"), { code: safeCode(error), stage })
  } finally {
    try { await client?.end() } catch { /* Keep the original diagnostic result. */ }
  }
}

async function main(args = process.argv.slice(2), env = process.env) {
  // This independent command is read-only; it cannot run migrations or seed.
  assertApproval("diagnose", args, env)
  const appDir = path.resolve(env.MEDUSA_APP_DIR || "/app/apps/backend")
  const appRequire = createRequire(path.join(appDir, "package.json"))
  const config = appRequire(path.join(appDir, "medusa-config.js")).projectConfig
  const { Client } = appRequire("@medusajs/framework/pg")
  const report = await diagnose({ config, Client })
  console.info(JSON.stringify(report, null, 2))
  return report
}
if (require.main === module) {
  main().catch((error) => {
    console.error(JSON.stringify({ ok: false, code: safeCode(error), stage: error.stage || "configuration" }))
    process.exitCode = 1
  })
}
module.exports = { diagnose, certificateReport, main, safeCode }
