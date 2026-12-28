import { describe, expect, it } from 'vitest'
import type { StatsRepository } from '../repositories/stats-repository'
import { StatsService } from './stats-service'

const empty: StatsRepository = {
  countByStatus: async () => [],
  countByCategory: async () => [],
  countByPriority: async () => [],
}

describe('StatsService', () => {
  it('traz todos os valores zerados quando não há chamado', async () => {
    expect(await new StatsService(empty).getSummary()).toEqual({
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    })
  })

  it('soma cada valor no seu lugar e o que falta triar em untriaged', async () => {
    const service = new StatsService({
      countByStatus: async () => [
        { value: 'open', count: 3 },
        { value: 'resolved', count: 2 },
      ],
      countByCategory: async () => [
        { value: 'billing', count: 4 },
        { value: null, count: 1 },
      ],
      countByPriority: async () => [
        { value: null, count: 1 },
        { value: 'urgent', count: 4 },
      ],
    })
    expect(await service.getSummary()).toEqual({
      byStatus: { open: 3, in_progress: 0, resolved: 2 },
      byCategory: { billing: 4, technical: 0, account: 0, other: 0, untriaged: 1 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 4, untriaged: 1 },
    })
  })
})
