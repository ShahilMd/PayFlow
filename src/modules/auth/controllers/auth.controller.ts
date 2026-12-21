import type { NextFunction, Request, Response } from 'express';

import { BaseController } from '../../../shared/base.controller.js';
import type { ApiSuccessResponse } from '../../../types/api.js';

import type { IAuthService } from '../services/auth.service.js';
import type { LoginDto, LoginResponseDto, ProfileResponseDto, RegisterDto, RegisterResponseDto } from '../types/auth.types.js';

export type RegisterRequest = Request<Record<string, string>, unknown, RegisterDto>;
export type LoginRequest = Request<Record<string, string>, unknown, LoginDto>;


/**
 * HTTP surface of the auth module.
 *
 * Handlers are arrow-function properties so they keep their `this` binding
 * when the router passes them around as bare function references.
 * Rejected promises are forwarded to the global error handler by Express 5,
 * so there is no try/catch here.
 */
export interface IAuthController {
  register(
    req: RegisterRequest,
    res: Response<ApiSuccessResponse<RegisterResponseDto>>,
    next: NextFunction
  ): Promise<void>;

  login(req: LoginRequest, res: Response<ApiSuccessResponse<LoginResponseDto>>,next: NextFunction): Promise<void>;

  profile(req: Request, res: Response<ApiSuccessResponse<ProfileResponseDto>>,next: NextFunction): Promise<void>;

}

export class AuthController extends BaseController implements IAuthController {
  constructor(private readonly authService: IAuthService) {
    super();
  }

  public register = async (
    req: RegisterRequest,
    res: Response<ApiSuccessResponse<RegisterResponseDto>>,
    next: NextFunction
  ): Promise<void> => {

    try {
      const result = await this.authService.register(req.body);
  
      this.sendResponse(res, 201, 'User registered successfully', result);      
    } catch (error) {
      this.handleError(error, next)
    }

  };

  public login = async (
    req: LoginRequest,
    res: Response<ApiSuccessResponse<LoginResponseDto>>,
    next: NextFunction
  ): Promise<void> => {
    try {
      const result = await this.authService.login(req.body);
  
      this.sendResponse(res, 200, 'Login successful', result);
    } catch (error) {
      this.handleError(error, next)
    }
  };

  public profile = async (req: Request, res: Response<ApiSuccessResponse<ProfileResponseDto>>,next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id as string

      const result = await this.authService.profile(userId)

      this.sendResponse(res,200,'Account retrive successful',result)
    } catch (error) {
      this.handleError(error, next)
    }
  }
}
