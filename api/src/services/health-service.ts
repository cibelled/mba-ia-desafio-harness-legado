import { DomainError } from '../domain/errors'
import type { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private health: HealthRepository) {}

  async check() {
    try {
      await this.health.ping()
    } catch (err) {
      console.log('health: banco fora', err)
      throw new DomainError('db_unavailable', 'Banco de dados não responde')
    }
    return { status: 'ok', db: 'ok' }
  }
}
