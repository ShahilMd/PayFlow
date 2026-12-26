import { randomUUID } from 'node:crypto';
import argon2, { type HashOptions } from 'argon2';

import { config } from '../../../config/env.js';
import { withTransaction } from '../../../database/index.js';
import {
  AuthorizationError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  NotFoundError,
} from '../../../errors/index.js';
import { isUniqueViolation } from '../../../errors/errors.js';
import { parseDurationToMs } from '../../../shared/duration.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from '../../../shared/token.js';

import type { IAuthRepository } from '../repositories/auth.repository.js';
import type {
  AuthSessionResponseDto,
  LoginContext,
  LoginDto,
  LoginResponseDto,
  ProfileResponseDto,
  RefreshResponseDto,
  RegisterDto,
  RegisterResponseDto,
} from '../types/auth.types.js';

const DEFAULT_CURRENCY = 'INR';
export const ARGON2_OPTIONS: HashOptions = { type: argon2.argon2id };

// Generated once when this module is loaded, reused for every login.
const DUMMY_PASSWORD_HASH = await argon2.hash('dummy_data_hash', ARGON2_OPTIONS);

export interface IAuthService {
  register(data: RegisterDto): Promise<RegisterResponseDto>;
  login(data: LoginDto, context?: LoginContext): Promise<LoginResponseDto>;
  profile(userId: string): Promise<ProfileResponseDto>;
  refresh(refreshToken: string): Promise<RefreshResponseDto>;
  session(userId: string): Promise<AuthSessionResponseDto>;
  logout(sessionId: string, userId: string): Promise<void>;
}

/**
 * Auth business rules: registration is atomic (user + wallet), login creates
 * a session plus refresh token atomically, and refresh rotates the refresh
 * token while keeping the session expiry fixed. Persistence lives in the
 * repository; HTTP concerns stay in the controller.
 */
export class AuthService implements IAuthService {
  constructor(private readonly authRepository: IAuthRepository) {}

  public async register(data: RegisterDto): Promise<RegisterResponseDto> {
    const user = {
      id: randomUUID(),
      email: data.email,
      // Hashing is CPU-bound, so do it before opening the database transaction.
      passwordHash: await argon2.hash(data.password, ARGON2_OPTIONS),
    };

    const wallet = {
      id: randomUUID(),
      userId: user.id,
      currency: DEFAULT_CURRENCY,
    };

    try {
      return await withTransaction(async (client) => {
        await this.authRepository.insertUser(client, user);
        await this.authRepository.insertWallet(client, wallet);

        return {
          userId: user.id,
          email: user.email,
          walletId: wallet.id,
          currency: wallet.currency,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EmailAlreadyRegisteredError();
      }

      throw error;
    }
  }

  public async login(data: LoginDto, context: LoginContext = {}): Promise<LoginResponseDto> {
    const user = await this.authRepository.findUserByEmail(data.email);

    // Always run one verify so response time does not reveal whether the email exists.
    const hashToVerify = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
    const passwordMatches = await argon2.verify(hashToVerify, data.password);

    if (!user || !passwordMatches) {
      throw new InvalidCredentialsError();
    }

    const sessionId = randomUUID();
    const sessionExpiresAt = new Date(Date.now() + parseDurationToMs(config.JWT_REFRESH_TOKEN_TTL));
    const refreshToken = generateRefreshToken();
    const accessToken = await generateAccessToken({ userId: user.id, sessionId });

    await withTransaction(async (client) => {
      await this.authRepository.insertSession(client, {
        id: sessionId,
        userId: user.id,
        expiresAt: sessionExpiresAt,
        userAgent: context.userAgent ?? null,
        ipAddress: context.ipAddress ?? null,
      });

      await this.authRepository.insertRefreshToken(client, {
        id: randomUUID(),
        sessionId,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: sessionExpiresAt,
      });
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: config.JWT_ACCESS_TOKEN_TTL,
      user: {
        id: user.id,
        email: user.email,
      },
    };
  }

  public async profile(userId: string): Promise<ProfileResponseDto> {
    const userProfile = await this.authRepository.getUserProfileById(userId);

    if (!userProfile) {
      throw new NotFoundError('User profile not found');
    }

    return {
      user: userProfile,
    };
  }

  public async refresh(refreshToken: string): Promise<RefreshResponseDto> {
    const tokenHash = hashRefreshToken(refreshToken);

    const outcome = await withTransaction(async (client) => {
      const tokenRecord = await this.authRepository.findRefreshTokenForUpdate(client, tokenHash);

      if (!tokenRecord) {
        throw new AuthorizationError('Invalid refresh token');
      }

      const sessionRecord = await this.authRepository.findSessionWithUserById(
        client,
        tokenRecord.session_id,
      );

      if (!sessionRecord) {
        throw new AuthorizationError('Invalid session');
      }

      if (sessionRecord.revoked_at !== null) {
        throw new AuthorizationError('Session revoked; login again');
      }

      const now = Date.now();

      if (sessionRecord.expires_at.getTime() <= now) {
        throw new AuthorizationError('Session expired; login again');
      }

      // Reuse of an already-rotated token means the token leaked. Revoke the
      // whole session, return normally so the revocation commits, then throw.
      if (tokenRecord.used_at !== null) {
        await this.authRepository.revokeSession(client, sessionRecord.session_id);
        return { tokenReused: true as const };
      }

      if (tokenRecord.revoked_at !== null || tokenRecord.expires_at.getTime() <= now) {
        throw new AuthorizationError('Refresh token expired or revoked');
      }

      const newRefreshToken = generateRefreshToken();
      const accessToken = await generateAccessToken({
        userId: sessionRecord.user_id,
        sessionId: sessionRecord.session_id,
      });

      await this.authRepository.markRefreshTokenUsed(client, tokenRecord.id);
      await this.authRepository.insertRefreshToken(client, {
        id: randomUUID(),
        sessionId: sessionRecord.session_id,
        tokenHash: hashRefreshToken(newRefreshToken),
        expiresAt: sessionRecord.expires_at,
      });
      await this.authRepository.updateSessionLastUsed(client, sessionRecord.session_id);

      return {
        tokenReused: false as const,
        accessToken,
        refreshToken: newRefreshToken,
      };
    });

    if (outcome.tokenReused) {
      throw new AuthorizationError('Refresh token reuse detected; session revoked');
    }

    return {
      accessToken: outcome.accessToken,
      refreshToken: outcome.refreshToken,
      tokenType: 'Bearer',
      expiresIn: config.JWT_ACCESS_TOKEN_TTL,
    };
  }

  public async session(userId: string): Promise<AuthSessionResponseDto> {
    const activeSessions = await this.authRepository.findActiveSessionsByUserId(userId);

    return {
      total: activeSessions.length,
      sessions: activeSessions.map((session) => ({
        id: session.id,
        createdAt: session.created_at.toISOString(),
        lastUsedAt: session.last_used_at.toISOString(),
        expiresAt: session.expires_at.toISOString(),
        userAgent: session.user_agent,
        ipAddress: session.ip_address,
      })),
    };
  }

  public async logout(sessionId: string, userId: string): Promise<void> {
    await withTransaction(async (client) => {
      await this.authRepository.revokeSession(client, sessionId, userId);
    });
  }
}
