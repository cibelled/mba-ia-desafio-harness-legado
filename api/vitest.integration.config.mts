import { defineConfig } from 'vitest/config'

// Gravado pela subida. Sem ele a configuração ainda precisa carregar: o knip a lê nos gates.
try {
  process.loadEnvFile(new URL('../.balcao/env', import.meta.url))
} catch {}

// Os testes apagam as tabelas: o banco é sempre outro, com o sufixo _test, e nunca o da cópia.
const { DATABASE_URL, DATABASE_URL_TEST } = process.env

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    fileParallelism: false,
    env: {
      DATABASE_URL: DATABASE_URL_TEST || (DATABASE_URL ? `${DATABASE_URL}_test` : ''),
    },
  },
})
