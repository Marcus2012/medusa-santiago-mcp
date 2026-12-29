const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const net = require("node:net")
const tls = require("node:tls")
const { once } = require("node:events")
const { spawnSync } = require("node:child_process")
const { Client } = require("@medusajs/framework/pg")
const { diagnose, main } = require("../../infra/docker/db-diagnose.cjs")

test("diagnostic requires an approved exact target before opening resources", async () => {
  await assert.rejects(main([], {}), /--approve/)
})
test("diagnostic refuses unverified TLS before connect", async () => {
  let constructed = false
  await assert.rejects(diagnose({ config: { databaseDriverOptions: { connection: { ssl: false } } },
    Client: class { constructor() { constructed = true } } }), { stage: "configuration" })
  assert.equal(constructed, false)
})
test("diagnostic redacts database/provider errors and always closes the client", async () => {
  let closed = false
  const ssl = { rejectUnauthorized: true }
  class FakeClient {
    constructor() { this.connectionParameters = { ssl } }
    on() {}
    async connect() { throw Object.assign(new Error("postgres://secret:password@host/db"), { code: "SELF_SIGNED_CERT_IN_CHAIN" }) }
    async end() { closed = true }
  }
  await assert.rejects(diagnose({ config: { databaseDriverOptions: { connection: { ssl } } }, Client: FakeClient }), (error) => {
    assert.equal(error.code, "SELF_SIGNED_CERT_IN_CHAIN")
    assert.equal(error.stage, "connect")
    assert.doesNotMatch(error.message, /password|postgres:\/\//)
    return true
  })
  assert.equal(closed, true)
})

const openssl = process.env.OPENSSL_BIN || (process.platform === "win32" ? "C:/Program Files/Git/usr/bin/openssl.exe" : "openssl")
const available = spawnSync(openssl, ["version"], { stdio: "ignore" }).status === 0

test("real pg TLS handshake and SELECT 1: trusted CA succeeds, wrong CA, hostname and expired certificates fail", { skip: !available && "OpenSSL required for ephemeral test certificates" }, async () => {
  const workspaceCache = path.resolve(__dirname, "../../.cache")
  fs.mkdirSync(workspaceCache, { recursive: true })
  const directory = fs.mkdtempSync(path.join(workspaceCache, "tls-diagnostic-"))
  const run = (...args) => {
    const result = spawnSync(openssl, args, { cwd: directory, encoding: "utf8" })
    assert.equal(result.status, 0, "OpenSSL must generate the ephemeral fixture certificates")
  }
  const servers = []
  const sockets = new Set()
  const i16 = (n) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b }
  const i32 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b }
  const frame = (type, data) => Buffer.concat([Buffer.from(type), i32(data.length + 4), data])
  const ready = () => frame("Z", Buffer.from("I"))
  async function fixture(cert) {
    const context = tls.createSecureContext({ key: fs.readFileSync(path.join(directory, "server.key")), cert: cert + ca })
    const server = net.createServer((socket) => {
      sockets.add(socket)
      socket.on("close", () => sockets.delete(socket))
      socket.on("error", () => {})
      socket.once("data", (request) => {
        assert.equal(request.readInt32BE(4), 80877103) // PostgreSQL SSLRequest.
        socket.write("S")
        const secure = new tls.TLSSocket(socket, { isServer: true, secureContext: context })
        secure.on("error", () => secure.destroy())
        let buffer = Buffer.alloc(0)
        let startup = true
        secure.on("data", (chunk) => {
          buffer = Buffer.concat([buffer, chunk])
          while (buffer.length >= (startup ? 4 : 5)) {
            const length = startup ? buffer.readInt32BE(0) : buffer.readInt32BE(1) + 1
            if (buffer.length < length) return
            const message = buffer.subarray(0, length)
            buffer = buffer.subarray(length)
            if (startup) {
              startup = false
              secure.write(Buffer.concat([frame("R", i32(0)), ready()]))
            } else if (message[0] === 81) { // Query; fixture never stores data.
              assert.equal(message.subarray(5, -1).toString(), "SELECT 1")
              const column = Buffer.concat([i16(1), Buffer.from("?column?\0"), i32(0), i16(0), i32(23), i16(4), i32(-1), i16(0)])
              secure.write(Buffer.concat([frame("T", column), frame("D", Buffer.concat([i16(1), i32(1), Buffer.from("1")])), frame("C", Buffer.from("SELECT 1\0")), ready()]))
            } else if (message[0] === 88) secure.end()
          }
        })
      })
    })
    servers.push(server)
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    return `postgres://fixture:unused@127.0.0.1:${server.address().port}/synthetic`
  }
  let ca
  try {
    run("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.pem", "-subj", "/CN=EphemeralTestCA", "-days", "2")
    run("req", "-newkey", "rsa:2048", "-nodes", "-keyout", "server.key", "-out", "server.csr", "-subj", "/CN=localhost")
    ca = fs.readFileSync(path.join(directory, "ca.pem"), "utf8")
    const sign = (name, san, days = "2") => {
      fs.writeFileSync(path.join(directory, "extensions.cnf"), `subjectAltName=${san}\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n`)
      if (days === "-1") {
        fs.writeFileSync(path.join(directory, "index.txt"), "")
        fs.writeFileSync(path.join(directory, "serial"), "1000\n")
        fs.writeFileSync(path.join(directory, "ca.cnf"), "[ca]\ndefault_ca=test\n[test]\ndatabase=index.txt\nserial=serial\nnew_certs_dir=.\ncertificate=ca.pem\nprivate_key=ca.key\ndefault_md=sha256\npolicy=policy\n[policy]\ncommonName=supplied\n")
        run("ca", "-batch", "-notext", "-config", "ca.cnf", "-in", "server.csr", "-out", name, "-startdate", "20200101000000Z", "-enddate", "20210101000000Z", "-extfile", "extensions.cnf")
      } else {
        run("x509", "-req", "-in", "server.csr", "-CA", "ca.pem", "-CAkey", "ca.key", "-CAcreateserial", "-out", name, "-days", days, "-extfile", "extensions.cnf")
      }
      return fs.readFileSync(path.join(directory, name), "utf8")
    }
    const validUrl = await fixture(sign("valid.pem", "IP:127.0.0.1,DNS:localhost"))
    const config = (databaseUrl, trustedCa = ca) => ({ databaseUrl, databaseDriverOptions: { connection: { ssl: { rejectUnauthorized: true, ca: trustedCa } } } })
    const report = await diagnose({ config: config(validUrl), Client })
    assert.equal(report.ok, true)
    assert.equal(report.select1, true)
    assert.equal(report.tls.authorized, true)
    assert.equal(report.tls.hostnameValidated, true)
    assert.match(report.tls.peerChain[0].issuer, /EphemeralTestCA/)
    await assert.rejects(diagnose({ config: config(validUrl, tls.rootCertificates[1]), Client }), { code: "SELF_SIGNED_CERT_IN_CHAIN", stage: "connect" })
    const wrongHost = await fixture(sign("wrong.pem", "DNS:wrong.example"))
    await assert.rejects(diagnose({ config: config(wrongHost), Client }), { code: "ERR_TLS_CERT_ALTNAME_INVALID", stage: "connect" })
    const expired = await fixture(sign("expired.pem", "IP:127.0.0.1", "-1"))
    await assert.rejects(diagnose({ config: config(expired), Client }), { code: "CERT_HAS_EXPIRED", stage: "connect" })
  } finally {
    for (const socket of sockets) socket.destroy()
    await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))))
    assert.ok(directory.startsWith(workspaceCache + path.sep))
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
