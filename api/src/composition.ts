// Único lugar da API que liga serviços a repositórios. http/ recebe tudo pronto e não importa este arquivo.
import type { Services } from './http/app'
import { suggestReply } from './integrations/ai-client'
import { attachmentRepository } from './repositories/attachment-repository'
import { healthRepository } from './repositories/health-repository'
import { replyRepository } from './repositories/reply-repository'
import { statsRepository } from './repositories/stats-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'
import { SuggestionService } from './services/suggestion-service'
import { TicketService } from './services/ticket-service'

const tickets = new TicketService(ticketRepository, replyRepository)

export const services: Services = {
  attachments: new AttachmentService(attachmentRepository, tickets),
  auth: new AuthService(userRepository),
  health: new HealthService(healthRepository),
  stats: new StatsService(statsRepository),
  suggestions: new SuggestionService(tickets, userRepository, suggestReply),
  tickets,
}
