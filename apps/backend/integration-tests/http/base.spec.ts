import { medusaIntegrationTestRunner } from "@medusajs/test-utils"

jest.setTimeout(120_000)

medusaIntegrationTestRunner({
  dbName: "medusa_santiago_test_http",
  testSuite: ({ api }) => {
    it("serves the official health endpoint", async () => {
      const response = await api.get("/health")
      expect(response.status).toBe(200)
    })
    it("protects Admin API without credentials", async () => {
      const response = await api.get("/admin/products", { validateStatus: () => true })
      expect(response.status).toBe(401)
    })
    it("requires a publishable key for Store API", async () => {
      const response = await api.get("/store/products", { validateStatus: () => true })
      expect(response.status).toBe(400)
    })
  },
})
