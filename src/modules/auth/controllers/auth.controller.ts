import type { NextFunction, Request, Response } from 'express';

import { AuthenticationError } from '../../../errors/index.js';
import { BaseController } from '../../../shared/base.controller.js';
import type { ApiSuccessResponse } from '../../../types/api.js';

import type { IAuthService } from '../services/auth.service.js';
import type {
  AuthSessionResponseDto,
  LoginDto,
  LoginResponseDto,
  ProfileResponseDto,
  RefreshDto,
  RefreshResponseDto,
  RegisterDto,
  RegisterResponseDto,
} from '../types/auth.types.js';

export type RegisterRequest = Request<
  Record<string, string>, // 1. req.params
  unknown, // 2. res.body (response body type)
  RegisterDto // 3. req.body
>;
export type LoginRequest = Request<Record<string, string>, unknown, LoginDto>;
export type RefreshRequest = Request<Record<string, string>, unknown, RefreshDto>;

/**
 * HTTP surface of the auth module.
 *
 * Handlers are arrow-function properties so they keep their `this` binding
 * when the router passes them around as bare function references.
 * Rejected promises are forwarded to the global error handler via
 * `handleError`, so no error is swallowed here.
 */
export interface IAuthController {
  register(
    req: RegisterRequest,
    res: Response<ApiSuccessResponse<RegisterResponseDto>>,
    next: NextFunction,
  ): Promise<void>;

  login(
    req: LoginRequest,
    res: Response<ApiSuccessResponse<LoginResponseDto>>,
    next: NextFunction,
  ): Promise<void>;

  profile(
    req: Request,
    res: Response<ApiSuccessResponse<ProfileResponseDto>>,
    next: NextFunction,
  ): Promise<void>;

  refresh(
    req: RefreshRequest,
    res: Response<ApiSuccessResponse<RefreshResponseDto>>,
    next: NextFunction,
  ): Promise<void>;

  session(
    req: Request,
    res: Response<ApiSuccessResponse<AuthSessionResponseDto>>,
    next: NextFunction,
  ): Promise<void>;

  logout(req: Request, res: Response<ApiSuccessResponse>, next: NextFunction): Promise<void>;
}

export class AuthController extends BaseController implements IAuthController {
  constructor(private readonly authService: IAuthService) {
    super();
  }

  public register = async (
    req: RegisterRequest,
    res: Response<ApiSuccessResponse<RegisterResponseDto>>,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.register(req.body);

      this.sendResponse(res, 201, 'User registered successfully', result);
    } catch (error) {
      this.handleError(error, next);
    }
  };

  public login = async (
    req: LoginRequest,
    res: Response<ApiSuccessResponse<LoginResponseDto>>,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.login(req.body, {
        userAgent: req.get('user-agent') ?? null,
        ipAddress: req.ip ?? null,
      });

      this.sendResponse(res, 200, 'Login successful', result);
    } catch (error) {
      this.handleError(error, next);
    }
  };

  public profile = async (
    req: Request,
    res: Response<ApiSuccessResponse<ProfileResponseDto>>,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        throw new AuthenticationError('Authentication required');
      }

      const result = await this.authService.profile(userId);

      this.sendResponse(res, 200, 'Account retrieved successfully', result);
    } catch (error) {
      this.handleError(error, next);
    }
  };

  public refresh = async (
    req: RefreshRequest,
    res: Response<ApiSuccessResponse<RefreshResponseDto>>,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.refresh(req.body.refreshToken);

      this.sendResponse(res, 200, 'Token refreshed successfully', result);
    } catch (error) {
      this.handleError(error, next);
    }
  };

  public session = async (
    req: Request,
    res: Response<ApiSuccessResponse<AuthSessionResponseDto>>,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        throw new AuthenticationError('Authentication required');
      }

      const result = await this.authService.session(userId);

      this.sendResponse(res, 200, 'Active sessions retrieved successfully', result);
    } catch (error) {
      this.handleError(error, next);
    }
  };

  public logout = async (
    req: Request,
    res: Response<ApiSuccessResponse>,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const sessionId = req.user?.sessionId;
      const userId = req.user?.id;

      if (!sessionId) {
        throw new AuthenticationError('Authentication required');
      }

      if (!userId) {
        throw new AuthenticationError('Authentication required');
      }

      await this.authService.logout(sessionId, userId);

      this.sendResponse(res, 200, 'Logged out successfully');
    } catch (error) {
      this.handleError(error, next);
    }
  };
}
