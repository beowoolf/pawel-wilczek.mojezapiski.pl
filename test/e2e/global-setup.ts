import { createTest, exposeContextToEnv } from '@nuxt/test-utils/e2e'

// Jedna budowa i jeden serwer Nuxt współdzielone przez wszystkie testy e2e.
export default async function setup() {
  const hooks = createTest({ rootDir: process.cwd() })
  await hooks.beforeAll()
  exposeContextToEnv()

  return () => hooks.afterAll()
}
