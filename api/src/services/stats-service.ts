import type { StatsRepository } from '../repositories/stats-repository'

export class StatsService {
  constructor(private stats: StatsRepository) {}

  async getSummary() {
    const [statuses, categories, priorities] = await Promise.all([
      this.stats.countByStatus(),
      this.stats.countByCategory(),
      this.stats.countByPriority(),
    ])

    // Todo valor possível aparece na resposta, mesmo sem nenhum chamado.
    const byStatus = { open: 0, in_progress: 0, resolved: 0 }
    for (const { value, count } of statuses) byStatus[value] = count

    const byCategory = { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }
    for (const { value, count } of categories) byCategory[value ?? 'untriaged'] = count

    const byPriority = { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }
    for (const { value, count } of priorities) byPriority[value ?? 'untriaged'] = count

    return { byStatus, byCategory, byPriority }
  }
}
