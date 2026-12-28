import type { Ticket } from '../domain/ticket'
import type { Classification } from '../integrations/ai-client'
import type { TriageRepository } from '../repositories/ticket-repository'

const BATCH_SIZE = 10

export class TriageService {
  constructor(
    private tickets: TriageRepository,
    private classify: (ticket: Ticket) => Promise<Classification>,
  ) {}

  async runOnce() {
    for (const ticket of await this.tickets.listPendingTriage(BATCH_SIZE)) {
      try {
        const { category, priority } = await this.classify(ticket)
        await this.tickets.update(ticket.id, { category, priority, triageStatus: 'done' })
        console.log(`chamado ${ticket.id} triado: ${category}/${priority}`)
      } catch (err) {
        console.log(`falha na triagem do chamado ${ticket.id}: ${err instanceof Error ? err.message : String(err)}`)
        await this.tickets.update(ticket.id, { triageStatus: 'failed' })
      }
    }
  }
}
