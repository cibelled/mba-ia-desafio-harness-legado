import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { server } from '../../config/server'
import { DomainError } from '../../domain/errors'
import type { CurrentUser, Role } from '../../domain/ticket'

declare module 'express-serve-static-core' {
  interface Request {
    user?: CurrentUser
  }
}

type TokenPayload = { sub: string; role: Role }

export function signToken(user: CurrentUser) {
  const payload: TokenPayload = { sub: user.id, role: user.role }
  return jwt.sign(payload, server.jwtSecret, { expiresIn: '8h' })
}

function verifyToken(token: string) {
  try {
    // A assinatura garante o formato: só signToken conhece o segredo.
    return jwt.verify(token, server.jwtSecret) as TokenPayload
  } catch {
    throw new DomainError('unauthorized', 'Token inválido')
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    throw new DomainError('unauthorized', 'Token ausente')
  }
  const payload = verifyToken(header.slice(7))
  req.user = { id: payload.sub, role: payload.role }
  next()
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(req).role)) {
      throw new DomainError('forbidden', 'Sem permissão')
    }
    next()
  }
}

// Só chamar depois do requireAuth.
export function currentUser(req: Request): CurrentUser {
  if (!req.user) throw new Error('rota sem requireAuth')
  return req.user
}
