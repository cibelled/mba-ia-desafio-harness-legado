import { Router } from 'express'
import { DomainError } from '../../domain/errors'
import { asyncHandler } from '../errors'
import { currentUser, requireAuth, signToken } from '../middlewares/auth'
import { AuthService, loginSchema, registerSchema, serializeUser } from '../../services/auth-service'
import { userRepository } from '../../repositories/user-repository'

const router = Router()
const authService = new AuthService(userRepository)

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new DomainError('validation_error', parsed.error.issues[0].message)
    }
    res.status(201).json(await authService.register(parsed.data))
  }),
)

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new DomainError('validation_error', parsed.error.issues[0].message)
    }
    const user = await authService.login(parsed.data)
    res.json({ token: signToken(user), user })
  }),
)

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await userRepository.findById(currentUser(req).id)
    if (!user) throw new DomainError('unauthorized', 'Usuário não encontrado')
    res.json(serializeUser(user))
  }),
)

export default router
