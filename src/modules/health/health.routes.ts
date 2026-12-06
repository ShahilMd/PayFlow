import { Router, type Response } from 'express';

import type { ApiSuccessResponse } from '../../types/api.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res: Response<ApiSuccessResponse>) => {
  const body: ApiSuccessResponse = {
    success: true,
    statusCode: 200,
    message: 'PayFlow API is running',
  };

  res.status(200).json(body);
});
