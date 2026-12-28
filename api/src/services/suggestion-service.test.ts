import { describe, expect, it, vi } from 'vitest'
import { DomainError } from '../domain/errors'
import type { CurrentUser, Ticket } from '../domain/ticket'
import type { User } from '../domain/user'
import { suggestReply } from '../integrations/ai-client'
import { SuggestionService } from './suggestion-service'

const ticket: Ticket = {
  id: 't1',
  title: 'Erro no login',
  description: 'Não consigo entrar',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'pending',
  customerId: 'c1',
  assigneeId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}
const maria: User = { id: 'c1', name: 'Maria', email: 'maria@x.com', passwordHash: 'x', role: 'customer', createdAt: new Date() }
const agent: CurrentUser = { id: 'a1', role: 'agent' }

function setup(customer: User | null = maria) {
  const getById = vi.fn(async (_user: CurrentUser, id: string) => {
    if (id !== ticket.id) throw new DomainError('not_found', 'Chamado não encontrado')
    return ticket
  })
  return { getById, service: new SuggestionService({ getById }, { findById: async () => customer }, suggestReply) }
}

describe('SuggestionService', () => {
  it('monta a sugestão fake com o nome do cliente e o título', async () => {
    const { service } = setup()
    expect(await service.suggest(agent, 't1')).toBe(
      'Olá, Maria! Recebemos o seu chamado "Erro no login" e a nossa equipe já está analisando.',
    )
  })

  it('usa "cliente" quando o cadastro não existe mais', async () => {
    const { service } = setup(null)
    expect(await service.suggest(agent, 't1')).toContain('Olá, cliente!')
  })

  it('recusa cliente antes de procurar o chamado', async () => {
    const { service, getById } = setup()
    await expect(service.suggest({ id: 'c1', role: 'customer' }, 'nao-existe')).rejects.toMatchObject({ code: 'forbidden' })
    expect(getById).not.toHaveBeenCalled()
  })

  it('repassa o erro de chamado inexistente', async () => {
    const { service } = setup()
    await expect(service.suggest(agent, 'nao-existe')).rejects.toMatchObject({ code: 'not_found' })
  })
})
