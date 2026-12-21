import type { NextFunction, Request } from 'express';

import { AuthenticationError } from '../../../errors/index.js';
import { BaseController } from '../../../shared/base.controller.js';

/**
 * Auth-specific controller helpers shared by every protected endpoint:
 * resolving the authenticated user or failing the request with a 401.
 */
export class AuthBaseController extends BaseController {
  protected getUserId(req: Request, next: NextFunction): string | null {
    const userId = req.user?.id;

    if (!userId) {
      next(new AuthenticationError('Authentication required'));
      return null;
    }

    return userId;
  }
}
