import type { Router } from 'express';

import { AuthController } from './controllers/auth.controller.js';
import { AuthRepository } from './repositories/auth.repository.js';
import { AuthRoute } from './routes/auth.routes.js';
import { AuthService } from './services/auth.service.js';
import {  leakyBucketRateLimitMiddleware } from '../../middleware/rateLimit.js';

/**
 * Composition root for the auth module.
 *
 * Wires the dependency graph in one place — repository → service → controller
 * → routes — so the wiring order is explicit and each class can be swapped for
 * a test double without touching its neighbours.
 */
export function createAuthRouter(): Router {
  const repository = new AuthRepository();
  // Injected Service 
  const service = new AuthService(repository);
  // Injected controller
  const controller = new AuthController(service);
  // rate limiter injection


  //  this is token Bucket algo implementation

  
  // const authLimiter = rateLimitMiddleware({
  //   capacity: 10,
  //   refillRatePerSec: 1, // 1 token every 10 seconds
  // });


  const authLimiter = leakyBucketRateLimitMiddleware({
    capacity: 5,
    leakRatePerSec: 0.1
  })

  return new AuthRoute(controller,authLimiter).getRouter();
}

/** Pre-built router for the application composition root. */
export const authRouter = createAuthRouter();
