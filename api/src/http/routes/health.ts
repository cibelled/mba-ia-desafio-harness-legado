import { Router } from 'express'
import { asyncHandler } from '../errors'
import { HealthService } from '../../services/health-service'
import { healthRepository } from '../../repositories/health-repository'

const router = Router()
const healthService = new HealthService(healthRepository)

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await healthService.check())
  }),
)

export default router
