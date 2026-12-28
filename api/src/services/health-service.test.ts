import { afterEach, describe, expect, it, vi } from 'vitest'
import { HealthService } from './health-service'

describe('HealthService', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('responde ok com o banco no ar', async () => {
    expect(await new HealthService({ ping: async () => {} }).check()).toEqual({ status: 'ok', db: 'ok' })
  })

  it('traduz a falha do banco e registra a causa no log', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const cause = new Error('conexão recusada')
    const service = new HealthService({ ping: () => Promise.reject(cause) })
    await expect(service.check()).rejects.toMatchObject({ code: 'db_unavailable' })
    expect(log).toHaveBeenCalledWith('health: banco fora', cause)
  })
})
