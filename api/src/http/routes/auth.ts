import { Router } from 'express'
import { asyncHandler } from '../errors'
import { currentUser, requireAuth, signToken } from '../middlewares/auth'
import type { AuthService } from '../../services/auth-service'

export function authRoutes(authService: AuthService) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      res.status(201).json(await authService.register(req.body))
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const user = await authService.login(req.body)
      res.json({ token: signToken(user), user })
    }),
  )

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json(await authService.getById(currentUser(req).id))
    }),
  )

  return router
}
