import type { Router } from 'express';

import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthRoute } from './auth.routes.js';
import { AuthService } from './auth.service.js';

/**
 * Composition root for the auth module.
 *
 * Wires the dependency graph in one place — repository → service → controller
 * → routes — so the wiring order is explicit and each class can be swapped for
 * a test double without touching its neighbours.
 */
export function createAuthRouter(): Router {
  const repository = new AuthRepository();
  const service = new AuthService(repository);
  const controller = new AuthController(service);

  return new AuthRoute(controller).getRouter();
}

/** Pre-built router for the application composition root. */
export const authRouter = createAuthRouter();
