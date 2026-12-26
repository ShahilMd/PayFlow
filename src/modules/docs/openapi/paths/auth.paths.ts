import {
  bearerSecurity,
  errorResponse,
  jsonContent,
  jsonResponse,
  rateLimitResponse,
  validationErrorResponse,
} from '../helpers.js';

const registerExample = {
  success: true,
  statusCode: 201,
  message: 'User registered successfully',
  data: {
    userId: '3f1d9a7e-6a7b-4f63-9f6e-7a8d2c4b1e90',
    email: 'user@example.com',
    walletId: 'd2c4e6f8-1234-4abc-8def-0123456789ab',
    currency: 'INR',
  },
};

const loginExample = {
  success: true,
  statusCode: 200,
  message: 'Login successful',
  data: {
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    refreshToken: 'opaque-refresh-token',
    tokenType: 'Bearer',
    expiresIn: '15m',
    user: {
      id: '3f1d9a7e-6a7b-4f63-9f6e-7a8d2c4b1e90',
      email: 'user@example.com',
    },
  },
};

const refreshExample = {
  success: true,
  statusCode: 200,
  message: 'Token refreshed successfully',
  data: {
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    refreshToken: 'rotated-opaque-refresh-token',
    tokenType: 'Bearer',
    expiresIn: '15m',
  },
};

const logoutExample = {
  success: true,
  statusCode: 200,
  message: 'Logged out successfully',
};

const profileExample = {
  success: true,
  statusCode: 200,
  message: 'Account retrieved successfully',
  data: {
    user: {
      id: '3f1d9a7e-6a7b-4f63-9f6e-7a8d2c4b1e90',
      email: 'user@example.com',
      wallet: {
        id: 'd2c4e6f8-1234-4abc-8def-0123456789ab',
        currency: 'INR',
      },
    },
  },
};

const sessionExample = {
  success: true,
  statusCode: 200,
  message: 'Active sessions retrieved successfully',
  data: {
    total: 1,
    sessions: [
      {
        id: '6b8d1f0e-2c4a-4d6f-8a0b-1c3e5f7a9b2d',
        createdAt: '2026-01-01T10:00:00.000Z',
        lastUsedAt: '2026-01-01T10:15:00.000Z',
        expiresAt: '2026-01-31T10:00:00.000Z',
        userAgent: 'Mozilla/5.0',
        ipAddress: '127.0.0.1',
      },
    ],
  },
};

export const authPaths = {
  '/auth/register': {
    post: {
      tags: ['Auth'],
      summary: 'Register a user',
      description: 'Creates a user and their default wallet atomically.',
      operationId: 'registerUser',
      requestBody: {
        required: true,
        content: jsonContent('RegisterRequest', {
          email: 'user@example.com',
          password: 'StrongPassword123!',
        }),
      },
      responses: {
        '201': jsonResponse('User registered', 'RegisterResponse', registerExample),
        '400': validationErrorResponse(),
        '409': errorResponse('Email is already registered'),
        '429': rateLimitResponse(),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
  '/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Log in',
      description:
        'Verifies credentials, creates a new auth session, and returns an access token plus a rotating refresh token.',
      operationId: 'loginUser',
      requestBody: {
        required: true,
        content: jsonContent('LoginRequest', {
          email: 'user@example.com',
          password: 'StrongPassword123!',
        }),
      },
      responses: {
        '200': jsonResponse('Login successful', 'LoginResponse', loginExample),
        '400': validationErrorResponse(),
        '401': errorResponse('Invalid email or password'),
        '429': rateLimitResponse(),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
  '/auth/refresh': {
    post: {
      tags: ['Auth'],
      summary: 'Rotate tokens',
      description:
        'Exchanges a valid refresh token for a new access token and refresh token. Reusing an already-rotated token revokes the entire session.',
      operationId: 'refreshAccessToken',
      requestBody: {
        required: true,
        content: jsonContent('RefreshRequest', {
          refreshToken: 'opaque-refresh-token',
        }),
      },
      responses: {
        '200': jsonResponse('Tokens rotated', 'RefreshResponse', refreshExample),
        '400': validationErrorResponse(),
        '403': errorResponse('Refresh token is invalid, expired, revoked, or was reused'),
        '429': rateLimitResponse(),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
  '/auth/logout': {
    post: {
      tags: ['Auth'],
      summary: 'Log out',
      description: 'Revokes the current session and all of its refresh tokens.',
      operationId: 'logoutUser',
      security: bearerSecurity,
      responses: {
        '200': jsonResponse('Logged out', 'LogoutResponse', logoutExample),
        '401': errorResponse('Missing, invalid, expired, or revoked access token'),
        '429': rateLimitResponse(),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
  '/auth/me': {
    get: {
      tags: ['Auth'],
      summary: 'Get the current account',
      description: 'Returns the authenticated user and their wallet when present.',
      operationId: 'getCurrentAccount',
      security: bearerSecurity,
      responses: {
        '200': jsonResponse('Account retrieved', 'ProfileResponse', profileExample),
        '401': errorResponse('Missing, invalid, expired, or revoked access token'),
        '404': errorResponse('User profile not found'),
        '429': rateLimitResponse(),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
  '/auth/session': {
    get: {
      tags: ['Auth'],
      summary: 'List active sessions',
      description:
        'Returns how many sessions are active for the authenticated user and their details.',
      operationId: 'listActiveSessions',
      security: bearerSecurity,
      responses: {
        '200': jsonResponse('Active sessions retrieved', 'SessionResponse', sessionExample),
        '401': errorResponse('Missing, invalid, expired, or revoked access token'),
        '429': rateLimitResponse(),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
};
