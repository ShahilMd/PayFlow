import type { RequestHandler } from 'express';
import { authenticate } from '../../../middleware/authenticate.js';
import { validateBody } from '../../../middleware/validate.js';
import { BaseRoute } from '../../../shared/base.route.js';

import type { IAuthController } from '../controllers/auth.controller.js';
import { loginSchema, refreshSchema, registerSchema } from '../schemas/auth.schema.js';

/**
 * Auth HTTP routes. The controller is injected by the module composition root
 * (`./index.ts`), so this class only decides *which* endpoints exist.
 */
export class AuthRoute extends BaseRoute {
  constructor(
    private readonly authController: IAuthController,
    private readonly authLimiter: (cost?: number) => RequestHandler,
  ) {
    super();
  }

  protected initializeRoutes(): void {
    this.router.post(
      '/register',
      this.authLimiter(2),
      validateBody(registerSchema),
      this.authController.register,
    );
    this.router.post(
      '/login',
      this.authLimiter(2),
      validateBody(loginSchema),
      this.authController.login,
    );
    this.router.post(
      '/refresh',
      this.authLimiter(1),
      validateBody(refreshSchema),
      this.authController.refresh,
    );
    this.router.post('/logout', authenticate, this.authLimiter(2), this.authController.logout);
    this.router.get('/me', authenticate, this.authLimiter(2), this.authController.profile);
    this.router.get('/session', authenticate, this.authLimiter(2), this.authController.session);
  }
}
