# PayFlow

A simplified payment platform: users own a wallet, transfer money, make payments, receive
refunds, and view transaction history. The project is built as a production-shaped Express +
PostgreSQL API so each layer can be understood and extended independently.

## Stack

| Concern    | Choice                                   |
| ---------- | ---------------------------------------- |
| Runtime    | Node.js (ESM) + TypeScript               |
| HTTP       | Express 5                                |
| Database   | PostgreSQL (`pg` pool + transactions)    |
| Validation | Zod                                      |
| Auth       | Argon2id password hashing + JWT (`jose`) |
| Logging    | Pino + pino-http                         |
| Security   | Helmet, CORS, JSON body limit            |
| Quality    | ESLint, Prettier, TypeScript strict mode |

## Getting started

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env
# JWT_SECRET must be at least 32 characters: openssl rand -hex 32

# 3. Start PostgreSQL (creates payflow and payflow_test)
docker compose up -d
# If the data volume already existed, create the test database once:
# docker compose exec postgres createdb -U postgres payflow_test

# 4. Apply migrations
npm run db:migrate

# 5. Start the dev server
npm run dev
```

The API is served at `http://localhost:3000/api/v1` by default.

## Scripts

| Script                    | Purpose                                           |
| ------------------------- | ------------------------------------------------- |
| `npm run dev`             | Start the API with hot reload                     |
| `npm run build`           | Compile `src/` to `dist/`                         |
| `npm start`               | Run the compiled build                            |
| `npm run typecheck`       | Type-check `src/`, `tests/`, and `scripts/`       |
| `npm run lint`            | Lint the whole repo                               |
| `npm run lint:fix`        | Lint and apply safe fixes                         |
| `npm run format`          | Format the whole repo with Prettier               |
| `npm run format:check`    | Verify formatting without changing files          |
| `npm run check`           | Format check + lint + typecheck (use before push) |
| `npm test`                | Run tests against `TEST_DATABASE_URL`             |
| `npm run db:migrate`      | Apply pending SQL migrations (main database)      |
| `npm run db:migrate:test` | Apply pending SQL migrations (test database)      |
| `npm run docs:generate`   | Generate the OpenAPI spec (`docs/openapi.json`)   |

`npm test` sets `NODE_ENV=test`, so the pool connects to `TEST_DATABASE_URL`. That database
starts empty, so run `npm run db:migrate:test` once before the first `npm test`.

## Project structure

```text
.
├── docs/
│   └── openapi.json            # Generated OpenAPI 3.1 spec
├── migrations/                 # Ordered, checksummed SQL migrations
├── scripts/
│   ├── generate-openapi.ts     # Writes docs/openapi.json
│   └── migrate.ts              # Migration runner (safe to re-run)
├── tests/
│   ├── unit/                   # Tests that need no database
│   └── integration/            # Tests that need a real PostgreSQL database
├── docker/
│   └── postgres/init/          # One-time test database creation
└── src/
    ├── app.ts                  # Express composition: middleware + routes
    ├── server.ts               # Process lifecycle: listen, signals, shutdown
    ├── config/
    │   ├── env.ts              # Fail-fast environment validation
    │   └── logger.ts           # Pino instance, redaction, dev transport
    ├── database/
    │   ├── index.ts            # Public surface of the database layer
    │   ├── pool.ts             # Connection pool
    │   ├── connection.ts       # Startup verification + shutdown close
    │   ├── query.ts            # Logged one-off queries
    │   ├── transaction.ts      # BEGIN/COMMIT/ROLLBACK with retries
    │   └── errors.ts           # PostgreSQL error guards
    ├── errors/
    │   └── index.ts            # AppError taxonomy (status code lives here)
    ├── middleware/
    │   ├── authenticate.ts     # Bearer-token verification for protected routes
    │   ├── error-handler.ts    # One response envelope for every failure
    │   ├── not-found.ts        # Unknown route → 404 error
    │   ├── request-logger.ts   # Request logs + correlation IDs
    │   └── validate.ts         # Zod body validation middleware
    ├── shared/
    │   ├── base.controller.ts  # Response envelope helpers for controllers
    │   ├── base.route.ts       # Router base class (deferred route binding)
    │   ├── field-errors.ts     # ZodError → error-envelope field errors
    │   └── token.ts            # JWT issue/verify
    ├── modules/
    │   ├── docs/               # Scalar UI, OpenAPI spec builder, route docs
    │   ├── auth/               # Routes → controller → service → repository
    │   │   ├── index.ts        # Composition root: wires the dependency graph
    │   │   ├── auth.routes.ts
    │   │   ├── auth.controller.ts
    │   │   ├── auth.base.controller.ts
    │   │   ├── auth.service.ts
    │   │   ├── auth.repository.ts
    │   │   ├── auth.schema.ts
    │   │   └── auth.types.ts
    │   └── health/
    │       └── health.routes.ts
    └── types/
        ├── api.ts              # Success/error response envelopes
        └── express.d.ts        # Request.user augmentation
```

### How a request flows

1. **Middleware** (`requestLogger`, `helmet`, `cors`, JSON parsing) runs.
2. **Route** selects a module and runs `validateBody` when there is input.
3. **Controller** stays thin: it calls one service method and shapes the response.
4. **Service** owns business rules; it throws domain errors instead of formatting them.
5. **Repository** owns the module's SQL and receives an explicit client for writes.
6. **Database layer** provides pooled queries and transactions.
7. **Error handler** turns any thrown error into the standard error envelope.

This keeps HTTP concerns out of services, business rules out of repositories, and SQL out of
controllers.

Each module exposes one composition root (`modules/auth/index.ts`) that builds its own
dependency graph, so wiring order lives in a single place and any class can be replaced by a
test double without touching its neighbours.

## API

Base path: `{BASE_URL}/{API_VERSION}` (default `/api/v1`).

Interactive API documentation (Scalar): `GET /api/v1/docs`

OpenAPI spec: `GET /api/v1/docs/openapi.json`, or generate the checked-in file with
`npm run docs:generate` (`docs/openapi.json`).

| Method | Path             | Body                      | Description                         |
| ------ | ---------------- | ------------------------- | ----------------------------------- |
| GET    | `/health`        | –                         | Liveness check                      |
| POST   | `/auth/register` | `{ "email", "password" }` | Create a user and wallet atomically |
| POST   | `/auth/login`    | `{ "email", "password" }` | Verify credentials, return a JWT    |

### Success envelope

```json
{
  "success": true,
  "statusCode": 201,
  "message": "User registered successfully",
  "data": {
    "userId": "…",
    "email": "user@example.com",
    "walletId": "…",
    "currency": "INR"
  }
}
```

### Error envelope

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [{ "field": "password", "message": "Password must be at least 12 characters" }]
}
```

- `errors` appears only for validation failures.
- `stack` appears only when `NODE_ENV` is not `production`.
- Every response includes `X-Request-Id`; include it when reporting a problem.

### Error taxonomy

| Class                         | Status |
| ----------------------------- | ------ |
| `ValidationError`             | 400    |
| `AuthenticationError`         | 401    |
| `InvalidCredentialsError`     | 401    |
| `AuthorizationError`          | 403    |
| `NotFoundError`               | 404    |
| `ConflictError`               | 409    |
| `EmailAlreadyRegisteredError` | 409    |
| `TooManyRequestsError`        | 429    |
| `InternalServerError`         | 500    |

## Database and migrations

- Migrations live in `migrations/` and run in filename order.
- Applied migrations are recorded in `schema_migrations` with a SHA-256 checksum.
- Re-running `npm run db:migrate` is safe; changed applied migrations fail fast.
- Multi-statement writes use `withTransaction`, which rolls back on failure and can retry
  serialization failures/deadlocks when `maxRetries` is set.

## Conventions

- **Named exports** everywhere; default exports are avoided.
- **kebab-case** file names, one responsibility per file.
- **Layering**: `routes → controller → service → repository → database`; controllers do not run
  SQL and services do not write it.
- **Dependency injection**: modules wire their own graph in `modules/<name>/index.ts`; classes
  receive collaborators through the constructor.
- **Validation at the edge** with Zod middleware; services trust their input types.
- **Errors are thrown, not formatted** in services; the error handler formats them.
- **Async controllers** rely on Express 5 forwarding rejected promises to the error handler.
- **Formatting** is enforced by Prettier; **correctness** by TypeScript strict mode and ESLint.

## Roadmap

- [x] Register with atomic user + wallet creation
- [x] Login with JWT access tokens
- [ ] Authentication middleware for protected routes
- [ ] Wallet balance and transaction history
- [ ] Transfers with idempotency keys
- [ ] Payments and refunds
