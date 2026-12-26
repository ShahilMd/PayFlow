import type { NextFunction, Request, Response } from 'express';
import { TokenBucketLimiter } from '../shared/rateLimit/tokenBucket.js';
import { LeakyBucketLimiter } from '../shared/rateLimit/leakyBucket.js';

interface RateLimitOptions {
  capacity?: number;
  refillRatePerSec?: number;
}

export function tokenBucketRateLimitMiddleware({
  capacity = 5,
  refillRatePerSec = 1,
}: RateLimitOptions = {}) {
  const limiter = new TokenBucketLimiter(capacity, refillRatePerSec);
  return (cost = 1) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const key = (req as { user?: { id: string } }).user?.id ?? req.ip ?? 'unknown';
      const result = limiter.consume(key, cost);

      res.setHeader('X-RateLimit-Remaining', String(result.remaningToken));

      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
        res.status(429).json({
          error: 'Too Many Requests',
          retryAfter: result.retryAfterSec,
        });
        return;
      }

      next();
    };
  };
}

interface LeakybucketOptions {
  capacity?: number;
  leakRatePerSec?: number;
}

export function leakyBucketRateLimitMiddleware({
  capacity = 5,
  leakRatePerSec = 1,
}: LeakybucketOptions = {}) {
  const limiter = new LeakyBucketLimiter(capacity, leakRatePerSec);

  return (cost = 1) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const key = (req as { user?: { id: string } }).user?.id ?? req.ip ?? 'unknown';
      const result = limiter.consume(key, cost);

      res.setHeader('X-RateLimit-Remaining', String(result.remainingSpace));

      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
        res.status(429).json({
          error: 'Too Many Requests',
          retryAfter: result.retryAfterSec,
        });
        return;
      }
      next();
    };
  };
}
