import { randomUUID } from 'node:crypto';
import argon2, { type HashOptions } from 'argon2';

import { config } from '../../../config/env.js';
import { withTransaction } from '../../../database/index.js';
import { EmailAlreadyRegisteredError, InvalidCredentialsError, NotFoundError } from '../../../errors/index.js';
import { generateAccessToken } from '../../../shared/token.js';

import type { IAuthRepository } from '../repositories/auth.repository.js';
import type { LoginDto, LoginResponseDto, ProfileResponseDto, RegisterDto, RegisterResponseDto } from '../types/auth.types.js';
import { isUniqueViolation } from '../../../errors/errors.js';

const DEFAULT_CURRENCY = 'INR';
const ARGON2_OPTIONS: HashOptions = { type: argon2.argon2id };

// Generated once when this module is loaded, reused for every login.
const DUMMY_PASSWORD_HASH = await argon2.hash('dummy_data_hash', ARGON2_OPTIONS);

export interface IAuthService {
  register(data: RegisterDto): Promise<RegisterResponseDto>;
  login(data: LoginDto): Promise<LoginResponseDto>;
  profile(userId: string): Promise<ProfileResponseDto>;
}

/**
 * Auth business rules: registration is atomic (user + wallet) and login issues
 * a JWT only after the password verifies. Persistence lives in the repository;
 * HTTP concerns stay in the controller.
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

  public async login(data: LoginDto): Promise<LoginResponseDto> {
    const user = await this.authRepository.findUserByEmail(data.email);

    // this is doing because to prevent timining attack mitigation 
    // in this attacker can predict by seeing the response time which email is exist in the db so we prevent that by adding a DUMMY_HASH this will try to give the response in almost same time 
    const hashToVerify = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
    const passwordMatches = await argon2.verify(hashToVerify, data.password)

    if ( !user || !passwordMatches) {
      throw new InvalidCredentialsError();
    }

    const accessToken = await generateAccessToken(user.id);

    return {
      accessToken,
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

      if(!userProfile){
        throw new NotFoundError("User profile not found")
      }

      return {
        user: userProfile
      }
  }
}
