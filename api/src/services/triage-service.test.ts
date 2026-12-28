import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ticket } from '../domain/ticket'
import { classifyTicket } from '../integrations/ai-client'
import type { TicketUpdate, TriageRepository } from '../repositories/ticket-repository'
import { TriageService } from './triage-service'

function pending(id: string, title: string): Ticket {
  return {
    id,
    title,
    description: 'Descrição qualquer',
    status: 'open',
    category: null,
    priority: null,
    triageStatus: 'pending',
    customerId: 'c1',
    assigneeId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}

class FakeTriageRepository implements TriageRepository {
  limits: number[] = []
  updates: [string, TicketUpdate][] = []

  constructor(private items: Ticket[]) {}

  async listPendingTriage(limit: number) {
    this.limits.push(limit)
    return this.items.slice(0, limit)
  }

  async update(id: string, data: TicketUpdate) {
    this.updates.push([id, data])
    return { ...this.items.find((t) => t.id === id)!, ...data }
  }
}

describe('TriageService', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('grava categoria e prioridade e marca done', async () => {
    const tickets = new FakeTriageRepository([pending('t1', 'Fatura errada, urgente')])
    await new TriageService(tickets, classifyTicket).runOnce()
    expect(tickets.updates).toEqual([['t1', { category: 'billing', priority: 'urgent', triageStatus: 'done' }]])
    expect(tickets.limits).toEqual([10])
  })

  it('marca failed com [falha-ia] no título e segue para o próximo', async () => {
    const tickets = new FakeTriageRepository([pending('t1', 'Teste [falha-ia]'), pending('t2', 'Esqueci a senha')])
    await new TriageService(tickets, classifyTicket).runOnce()
    expect(tickets.updates).toEqual([
      ['t1', { triageStatus: 'failed' }],
      ['t2', { category: 'account', priority: 'medium', triageStatus: 'done' }],
    ])
  })

  it('não faz nada sem chamado pendente', async () => {
    const tickets = new FakeTriageRepository([])
    await new TriageService(tickets, classifyTicket).runOnce()
    expect(tickets.updates).toEqual([])
  })
})
