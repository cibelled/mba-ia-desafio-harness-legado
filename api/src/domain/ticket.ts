export type Role = 'customer' | 'agent' | 'admin'

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved'] as const
export const TICKET_CATEGORIES = ['billing', 'technical', 'account', 'other'] as const
export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const

export type TicketStatus = (typeof TICKET_STATUSES)[number]
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]
export type TicketPriority = (typeof TICKET_PRIORITIES)[number]

export type TriageStatus = 'pending' | 'done' | 'failed'

export interface Ticket {
  id: string
  title: string
  description: string
  status: TicketStatus
  category: TicketCategory | null
  priority: TicketPriority | null
  triageStatus: TriageStatus
  customerId: string
  assigneeId: string | null
  createdAt: Date
  updatedAt: Date
}

export interface Reply {
  id: string
  ticketId: string
  authorId: string
  body: string
  createdAt: Date
  author: { id: string; name: string; role: Role }
}

export interface Attachment {
  id: string
  ticketId: string
  uploaderId: string
  originalName: string
  storedName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
}

export interface TicketDetails extends Ticket {
  replies: Reply[]
  attachments: Attachment[]
}

export interface CurrentUser {
  id: string
  role: Role
}

export function formatTicketRef(ticket: { id: string; title: string }) {
  return `#${ticket.id.slice(0, 8)} (${ticket.title})`
}
