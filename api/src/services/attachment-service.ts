import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { server } from '../config/server'
import { DomainError } from '../domain/errors'
import type { CurrentUser } from '../domain/ticket'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import type { TicketService } from './ticket-service'

const { uploadDir } = server

const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain']

type UploadedFile = {
  originalName: string
  mimeType: string
  sizeBytes: number
  content: Buffer
}

export class AttachmentService {
  constructor(
    private attachments: AttachmentRepository,
    private tickets: Pick<TicketService, 'getById'>,
  ) {}

  async upload(user: CurrentUser, ticketId: string, file: UploadedFile | undefined) {
    // O 404 do chamado alheio vem antes de qualquer validação do arquivo.
    await this.tickets.getById(user, ticketId)

    if (!file) {
      throw new DomainError('validation_error', 'Envie o arquivo no campo file')
    }
    if (file.sizeBytes > MAX_SIZE) {
      throw new DomainError('file_too_large', 'O arquivo pode ter no máximo 5 MB')
    }
    if (!ALLOWED_TYPES.includes(file.mimeType)) {
      throw new DomainError('unsupported_type', 'Tipo de arquivo não suportado')
    }

    fs.mkdirSync(uploadDir, { recursive: true })
    const storedName = crypto.randomUUID() + path.extname(file.originalName)
    fs.writeFileSync(path.join(uploadDir, storedName), file.content)

    return this.attachments.create({
      ticketId,
      uploaderId: user.id,
      originalName: file.originalName,
      storedName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    })
  }

  async getForDownload(user: CurrentUser, attachmentId: string) {
    const attachment = await this.attachments.findById(attachmentId)
    if (!attachment) {
      throw new DomainError('not_found', 'Anexo não encontrado')
    }
    try {
      await this.tickets.getById(user, attachment.ticketId)
    } catch {
      throw new DomainError('not_found', 'Anexo não encontrado')
    }
    return { attachment, filePath: path.join(uploadDir, attachment.storedName) }
  }
}
