import { authenticate } from '../../middleware/authenticate.js';
import { validateBody } from '../../middleware/validate.js';
import { BaseRoute } from '../../shared/base.route.js';

import type { IAuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schema.js';

/**
 * Auth HTTP routes. The controller is injected by the module composition root
 * (`./index.ts`), so this class only decides *which* endpoints exist.
 */
export class AuthRoute extends BaseRoute {
  constructor(private readonly authController: IAuthController) {
    super();
  }

  protected initializeRoutes(): void {
    this.router.post('/register', validateBody(registerSchema), this.authController.register);
    this.router.post('/login', validateBody(loginSchema), this.authController.login);
    this.router.get('/me', authenticate, this.authController.profile)
  }
}
