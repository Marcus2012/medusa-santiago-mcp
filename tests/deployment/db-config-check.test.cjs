const { test } = require("node:test")
const assert = require("node:assert/strict")
const { rootCertificates } = require("node:tls")
const { X509Certificate } = require("node:crypto")
const { ModulesSdkUtils } = require("@medusajs/framework/utils")
const { inspectDatabaseConfig } = require("../../infra/docker/db-config-check.cjs")

const ca = rootCertificates[0].trim()
const config = (ssl = { rejectUnauthorized: true, ca }) => ({
  databaseUrl: "postgres://fixture:synthetic-password@database.example.com:5432/medusa",
  databaseDriverOptions: { connection: { ssl } },
  workerMode: "shared",
})

test("offline diagnostic uses Medusa/Knex/pg and reports CA fingerprints without credentials or PEM", async () => {
  const report = await inspectDatabaseConfig(config(), ModulesSdkUtils)
  assert.equal(report.connectionAttempted, false)
  assert.equal(report.rejectUnauthorized, true)
  assert.equal(report.host, "database.example.com")
  assert.equal(report.port, 5432)
  assert.equal(report.workerMode, "shared")
  assert.equal(report.customCaCount, 1)
  assert.equal(report.caCertificates[0].fingerprint256, new X509Certificate(ca).fingerprint256)
  assert.doesNotMatch(JSON.stringify(report), /synthetic-password|postgres:\/\/|BEGIN CERTIFICATE|fixture/)
})

test("offline diagnostic distinguishes public trust from an explicit CA", async () => {
  const report = await inspectDatabaseConfig(config({ rejectUnauthorized: true }), ModulesSdkUtils)
  assert.equal(report.customCaCount, 0)
  assert.deepEqual(report.caCertificates, [])
})

test("offline diagnostic refuses disabled verification or overridden hostname verification", async () => {
  for (const ssl of [false, { rejectUnauthorized: false }, { rejectUnauthorized: true, checkServerIdentity: () => {} }]) {
    await assert.rejects(inspectDatabaseConfig(config(ssl), ModulesSdkUtils), /must verify/)
  }
})

test("offline diagnostic detects a URL replacing the explicit CA in the real pg parser", async () => {
  await assert.rejects(inspectDatabaseConfig({ ...config(), databaseUrl: `${config().databaseUrl}?sslmode=verify-full` }, ModulesSdkUtils), /must verify|replaced/)
})
