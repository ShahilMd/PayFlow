import type { Request, Response } from 'express';

import type { ApiSuccessResponse } from '../../types/api.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { loginUser, registerUser, type LoginResult, type RegisterResult } from './auth.service.js';

type RegisterRequest = Request<Record<string, string>, unknown, RegisterInput>;
type LoginRequest = Request<Record<string, string>, unknown, LoginInput>;

export async function registerController(
  req: RegisterRequest,
  res: Response<ApiSuccessResponse<RegisterResult>>,
): Promise<void> {
  // req.body is validated and normalized by validateBody(registerSchema).
  const result = await registerUser(req.body);

  res.status(201).json({
    success: true,
    statusCode: 201,
    message: 'User registered successfully',
    data: result,
  });
}

export async function loginController(
  req: LoginRequest,
  res: Response<ApiSuccessResponse<LoginResult>>,
): Promise<void> {
  // req.body is validated and normalized by validateBody(loginSchema).
  const result = await loginUser(req.body);

  res.status(200).json({
    success: true,
    statusCode: 200,
    message: 'Login successful',
    data: result,
  });
}
