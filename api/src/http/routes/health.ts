import { Router } from 'express'
import { asyncHandler } from '../errors'
import type { HealthService } from '../../services/health-service'

export function healthRoutes(healthService: HealthService) {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json(await healthService.check())
    }),
  )

  return router
}
