import type { AddressInfo } from 'net'
import express from 'express'
import multer from 'multer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DomainError } from '../domain/errors'
import { asyncHandler, errorHandler, notFoundHandler } from './errors'

// Express de verdade: o que importa é a resposta que sai na rede.
async function respond(err: unknown, init?: RequestInit) {
  const app = express()
  app.use(express.json())
  app.all(
    '/falha',
    asyncHandler(async () => {
      throw err
    }),
  )
  app.use(notFoundHandler)
  app.use(errorHandler)
  const server = app.listen(0)
  try {
    await new Promise((resolve) => server.once('listening', resolve))
    const { port } = server.address() as AddressInfo
    const res = await fetch(`http://localhost:${port}${init?.method === 'PUT' ? '/nada' : '/falha'}`, init)
    return { status: res.status, body: await res.json() }
  } finally {
    server.close()
  }
}

describe('errorHandler', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const cases: [DomainError['code'], number][] = [
    ['db_unavailable', 503],
    ['email_taken', 409],
    ['file_too_large', 413],
    ['forbidden', 403],
    ['invalid_credentials', 401],
    ['invalid_transition', 409],
    ['not_found', 404],
    ['unauthorized', 401],
    ['unsupported_type', 415],
    ['validation_error', 422],
  ]

  it.each(cases)('traduz %s para %i', async (code, status) => {
    expect(await respond(new DomainError(code, 'mensagem'))).toEqual({ status, body: { error: code, message: 'mensagem' } })
  })

  it('traduz erro do multer para 422 com a mensagem dele', async () => {
    expect(await respond(new multer.MulterError('LIMIT_UNEXPECTED_FILE'))).toEqual({
      status: 422,
      body: { error: 'validation_error', message: 'Unexpected file field' },
    })
  })

  it('responde 400 para JSON inválido', async () => {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":' }
    expect(await respond(null, init)).toEqual({ status: 400, body: { error: 'bad_request', message: 'JSON inválido' } })
  })

  it('responde 500 sem vazar a mensagem de erro inesperado', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const expected = { status: 500, body: { error: 'internal_error', message: 'Erro interno' } }
    expect(await respond(new Error('senha do banco'))).toEqual(expected)
    // Status embutido no erro (http-errors) não vale: só o código do domínio define o status.
    expect(await respond(Object.assign(new Error('grande'), { status: 413, type: 'entity.too.large' }))).toEqual(expected)
    expect(await respond('texto solto')).toEqual(expected)
    expect(log).toHaveBeenCalledTimes(3)
  })

  it('responde 404 para rota inexistente', async () => {
    expect(await respond(null, { method: 'PUT' })).toEqual({
      status: 404,
      body: { error: 'not_found', message: 'Rota não encontrada' },
    })
  })
})
