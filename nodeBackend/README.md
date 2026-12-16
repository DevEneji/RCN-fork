# Church Web Application — Node.js Backend

> **Node.js/Express REST API** for the Church Web Application.  
> Provides authentication, member management, attendance, events, announcements, sermons, rosters, first-timers follow-up, and donation record management.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Technology Stack](#technology-stack)
3. [Architecture](#architecture)
4. [Prerequisites](#prerequisites)
5. [Installation](#installation)
6. [Environment Variables](#environment-variables)
7. [Database Setup](#database-setup)
8. [Running the Server](#running-the-server)
9. [Testing](#testing)
10. [API Documentation](#api-documentation)
11. [Authentication Flow](#authentication-flow)
12. [Role & Permission Model](#role--permission-model)
13. [API Endpoint Summary](#api-endpoint-summary)
14. [External Integrations](#external-integrations)
15. [Deployment](#deployment)
16. [Troubleshooting](#troubleshooting)
17. [Known Limitations](#known-limitations)

---

## Project Overview

This is the **Node.js/Express backend** for the church web application. It:

- Manages all core church data (members, profiles, departments, events, attendance, etc.)
- Exposes a versioned REST API at `/api/v1/`
- Integrates with a **Python/Django service** for specialist tasks (transcription, analytics, reports, AI)
- Is designed to be consumed by a separately-developed frontend

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js v24 LTS |
| Framework | Express.js v4 |
| Language | JavaScript (CommonJS) |
| Database | PostgreSQL |
| ORM | Prisma v5 |
| Auth | JWT (access + refresh tokens) + bcryptjs |
| Validation | Joi |
| API Docs | Swagger UI + OpenAPI 3.0 |
| Testing | Jest + Supertest |
| Logging | Pino + pino-pretty |

| Code Quality | ESLint + Prettier |

---

## Architecture

```
church-backend/
├── src/
│   ├── app.js                  # Express app factory
│   ├── server.js               # HTTP server entry point
│   ├── config/
│   │   ├── env.js              # Validated env config
│   │   ├── database.js         # Prisma client
│   │   └── logger.js           # Pino logger
│   ├── routes/
│   │   └── index.js            # Central route registry
│   ├── modules/
│   │   ├── auth/               # Authentication & token lifecycle
│   │   ├── profiles/           # User profile management
│   │   ├── members/            # Church membership records
│   │   ├── departments/        # Departments & member assignments
│   │   ├── events/             # Church events
│   │   ├── announcements/      # Announcements
│   │   ├── attendance/         # Attendance tracking & summaries
│   │   ├── firstTimers/        # First-timer registration & follow-up
│   │   ├── rosters/            # Service rosters
│   │   ├── sermons/            # Sermon metadata & transcription


│   ├── middleware/
│   │   ├── authenticate.js     # JWT verification
│   │   ├── authorize.js        # RBAC (role hierarchy)
│   │   ├── validate.js         # Joi request validation
│   │   ├── errorHandler.js     # Centralized error handling
│   │   ├── notFound.js         # 404 handler
│   │   ├── rateLimiter.js      # express-rate-limit instances
│   │   └── internalAuth.js     # Python service API key auth
│   ├── services/
│   │   └── pythonClient.js     # Axios client for Django service
│   ├── utils/
│   │   ├── response.js         # Standard response helpers
│   │   └── query.js            # Pagination & search helpers
│   ├── errors/
│   │   └── AppError.js         # Custom error classes
│   └── docs/
│       └── openapi.yaml        # OpenAPI 3.0 spec
├── prisma/
│   ├── schema.prisma           # Full DB schema
│   └── seed.js                 # Development seed data
├── tests/
│   ├── setup.js                # Jest env setup
│   ├── helpers/testHelpers.js  # Shared fixtures
│   ├── unit/                   # Unit tests
│   └── integration/            # Integration tests (mock DB)
├── .env.example                # Environment template
└── package.json
```

Each module follows the pattern:
- `*.validation.js` — Joi schemas
- `*.service.js`    — Business logic
- `*.controller.js` — HTTP request handling
- `*.routes.js`     — Express router

---

## Prerequisites

- **Node.js** v20+ (v24 recommended — see `.nvmrc`)
- **PostgreSQL** 15+
- **npm** 10+

- The **Python/Django** service running (optional for transcription/analytics)

---

## Installation

```bash
# 1. Clone the repository
git clone <repo-url>
cd church-web-app/backend-node

# 2. Install dependencies
npm install

# 3. Copy the environment template
cp .env.example .env

# 4. Edit .env with your real values
# (See Environment Variables section below)

# 5. Generate the Prisma client
npm run db:generate
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in the values:

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | Min 64 chars — signs access tokens |
| `JWT_EXPIRES_IN` | — | Default: `15m` |
| `JWT_REFRESH_SECRET` | ✅ | Min 64 chars — signs refresh tokens |
| `JWT_REFRESH_EXPIRES_IN` | — | Default: `7d` |
| `PORT` | — | Default: `5000` |
| `CORS_ORIGINS` | ✅ | Comma-separated allowed frontend URLs |




| `PYTHON_SERVICE_URL` | — | Django service URL (default: `http://localhost:8001`) |
| `SERVICE_JWT_SECRET` | Required when calling Django | Shared HS256 signing secret; must match Django's `SERVICE_JWT_SECRET` |
| `SERVICE_JWT_ISSUER` | — | Default: `church-express` |
| `SERVICE_JWT_AUDIENCE` | — | Default: `church-django` |
| `LOG_LEVEL` | — | Default: `info` |
| `BCRYPT_SALT_ROUNDS` | — | Default: `12` |

> ⚠️ **Never commit `.env` to version control.**  
> Generate strong secrets with: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

---

## Database Setup

```bash
# Create and apply migrations (development)
npm run db:migrate

# Apply migrations in production (no prompts)
npm run db:migrate:prod

# Seed development data (creates test users)
npm run db:seed

# Open Prisma Studio (database GUI)
npm run db:studio

# Reset and re-seed (DESTRUCTIVE)
npm run db:reset
```

### Seed Credentials (development only)

| Email | Password | Role |
|-------|----------|------|
| `admin@church.org` | `Password123!` | SUPER_ADMIN |
| `pastor@church.org` | `Password123!` | PASTOR |
| `alice@church.org` | `Password123!` | MEMBER |

---

## Running the Server

```bash
# Development (with auto-restart via nodemon)
npm run dev

# Production
npm start

# Lint
npm run lint
npm run lint:fix

# Format
npm run format
```

Server starts at: `http://localhost:5000`

---

## Testing

Tests use **Jest** + **Supertest** with a **mocked database layer** — no real PostgreSQL connection is needed for unit and integration tests.

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run with coverage report
npm run test:coverage
```

> For end-to-end integration tests against a real database, set `TEST_DATABASE_URL` in `.env` pointing to a dedicated test PostgreSQL database.

---

## API Documentation

Swagger UI is available at:

```
http://localhost:5000/api/docs
```

The raw OpenAPI 3.0 spec is at: `src/docs/openapi.yaml`

---

## Authentication Flow

1. `POST /api/v1/auth/register` creates a user and profile. Automated email verification is currently unavailable.
2. `GET /api/v1/auth/verify-email?token=...` verifies an email address using a valid previously issued token.
3. `POST /api/v1/auth/login` returns an access token, refresh token, and user.
4. Include the access token in protected requests using `Authorization: Bearer <accessToken>`.
5. `POST /api/v1/auth/refresh` exchanges a refresh token for a new token pair.
6. `POST /api/v1/auth/logout` invalidates the current access-token version.

**Token lifetimes**: Access token `15m`, refresh token `7d` (configurable via environment variables).

**Password recovery**: `POST /api/v1/auth/forgot-password` and `POST /api/v1/auth/resend-verification` do not send emails while email delivery is disabled. `POST /api/v1/auth/reset-password` remains available for a valid previously issued reset token.

---
## Role & Permission Model

Roles form a strict hierarchy (ascending privilege):

```
MEMBER → WORKER → DEPARTMENT_HEAD → PASTOR → ADMIN → SUPER_ADMIN
```

| Role | Can do |
|------|--------|
| MEMBER | View public events, announcements, sermons; manage own profile |
| WORKER | All of MEMBER + record attendance, register first-timers, view rosters/members |
| DEPARTMENT_HEAD | All of WORKER + create/update rosters, assign department members |
| PASTOR | All of DEPARTMENT_HEAD + create/update sermons, view attendance summaries, view donations |
| ADMIN | All of PASTOR + create events, announcements, departments, members |
| SUPER_ADMIN | Full system access |

A user with a higher role automatically inherits all lower-role permissions.

---

## API Endpoint Summary

### Auth — `/api/v1/auth`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/register` | None | Register |
| POST | `/login` | None | Login |
| POST | `/refresh` | None | Refresh tokens |
| POST | `/logout` | Bearer | Logout |
| GET | `/me` | Bearer | Current user |
| GET | `/verify-email` | None | Verify using a valid previously issued token; registration does not send verification emails |
| POST | `/forgot-password` | None | Email-based recovery delivery currently unavailable |
| POST | `/resend-verification` | None | Email delivery currently unavailable |
| POST | `/reset-password` | None | Apply reset |
| POST | `/change-password` | Bearer | Change password |

### Profiles — `/api/v1/profiles`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/me` | MEMBER | My profile |
| PATCH | `/me` | MEMBER | Update my profile |
| GET | `/:id` | ADMIN | Any profile |
| PATCH | `/:id` | ADMIN | Update any profile |

### Members — `/api/v1/members`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/` | WORKER | List members |
| POST | `/` | ADMIN | Create member record |
| GET | `/:id` | WORKER | Get member |
| PATCH | `/:id` | ADMIN | Update member |

### Departments — `/api/v1/departments`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/` | MEMBER | List departments |
| POST | `/` | ADMIN | Create department |
| GET | `/:id` | MEMBER | Department details |
| PATCH | `/:id` | ADMIN | Update department |
| POST | `/:id/members` | DEPARTMENT_HEAD | Assign member |
| DELETE | `/:id/members/:memberId` | DEPARTMENT_HEAD | Remove member |

### Events — `/api/v1/events`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/` | Public | List published events |
| POST | `/` | ADMIN | Create event |
| GET | `/:id` | Public | Event details |
| PATCH | `/:id` | ADMIN | Update event |
| DELETE | `/:id` | ADMIN | Archive/delete |

### Announcements — `/api/v1/announcements`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/` | Public | List published |
| POST | `/` | ADMIN | Create |
| GET | `/:id` | Public | Details |
| PATCH | `/:id` | ADMIN | Update |

### Attendance — `/api/v1/attendance`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| POST | `/` | WORKER | Record attendance |
| POST | `/bulk` | WORKER | Bulk record |
| GET | `/` | WORKER | List records |
| GET | `/summary` | PASTOR | Attendance summary |

### First Timers — `/api/v1/first-timers`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| POST | `/` | WORKER | Register first-timer |
| GET | `/` | WORKER | List records |
| GET | `/:id` | WORKER | Get record |
| PATCH | `/:id` | WORKER | Update follow-up |

### Rosters — `/api/v1/rosters`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/` | WORKER | List rosters |
| POST | `/` | DEPARTMENT_HEAD | Create roster |
| GET | `/:id` | WORKER | Roster details |
| PATCH | `/:id` | DEPARTMENT_HEAD | Update roster |

### Sermons — `/api/v1/sermons`
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/` | Public | List published sermons |
| POST | `/` | PASTOR | Create sermon |
| GET | `/:id` | Public | Sermon details |
| PATCH | `/:id` | PASTOR | Update sermon |
| POST | `/:id/transcription-jobs` | ADMIN | Automatic speech-to-text (not implemented; returns 501) |
| PUT | `/:id/transcript` | ADMIN | Import admin-provided transcript text/SRT/VTT |
| GET | `/:id/transcript` | MEMBER | Get transcript |

### Donations & Payments
| Method | Endpoint | Min Role | Description |
|--------|----------|----------|-------------|
| GET | `/api/v1/donations` | PASTOR | List donations |
| GET | `/api/v1/donations/:id` | PASTOR | Donation details |


---

## External Integrations

### Python/Django Service

The Node.js backend delegates specialist tasks to the Django service running at `PYTHON_SERVICE_URL`. Every Express-to-Django request carries a short-lived HS256 JWT in `Authorization: Bearer <token>`. The signing secret, issuer, and audience must match the Django service configuration. Tokens expire after 60 seconds.

**Integration points:**

| Django Endpoint | Purpose |
|----------------|---------|
| `PUT /internal/v1/sermons/:sermon_id/transcript` | Import transcript text, SRT, or VTT |
| `GET /internal/v1/sermons/:sermon_id/transcript` | Retrieve an imported transcript |
| `GET /internal/v1/sermons/transcripts/search` | Search imported transcripts |
| `/internal/v1/analytics/attendance` | Attendance analytics (currently sample data) |
| `/internal/v1/reports` | Report jobs (generation not yet implemented) |

If the Python service is unavailable, the backend returns an `ExternalServiceError (502)` and does not crash.

---

## Deployment

### Environment
- Set `NODE_ENV=production`
- Use a secrets manager (AWS Secrets Manager, Doppler, etc.) for credentials
- Apply database migrations before starting: `npm run db:migrate:prod`

### Recommended stack
- **Process manager**: PM2 or Docker + node:alpine
- **Reverse proxy**: Nginx or a cloud load balancer
- **Database**: Managed PostgreSQL (Supabase, AWS RDS, Neon)

### Docker (example)
```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN npx prisma generate
EXPOSE 5000
CMD ["node", "src/server.js"]
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `Missing required environment variable: DATABASE_URL` | Copy `.env.example` to `.env` and set all required values |
| Prisma client not found | Run `npm run db:generate` |
| Database connection refused | Ensure PostgreSQL is running and `DATABASE_URL` is correct |
| JWT token expired immediately | Check server clock; increase `JWT_EXPIRES_IN` |

| CORS error | Add your frontend URL to `CORS_ORIGINS` in `.env` |
| Python service 502 | Python service is offline — check `PYTHON_SERVICE_URL` |

---

## Known Limitations

1. **Email delivery** — Automated email delivery is currently disabled. Registration verification emails and password-reset emails are not sent.

2. **File uploads** — `multer` is included as a dependency. Media upload endpoints (sermon audio/video, profile avatars) are not yet implemented — URLs are stored as plain strings provided by the client. Add a cloud storage adapter (AWS S3, Cloudinary) as needed.

3. **Python service contract** — The integration assumes the Django service conforms to the endpoint contracts defined in `src/services/pythonClient.js` and documented in the OpenAPI spec under `Specialist services — Django`. The contracts must be agreed with the Python developer before integration.

4. **Attendance summary raw query** — The weekly breakdown in `attendance.service.js` uses a raw PostgreSQL query (`prisma.$queryRaw`). This will not work on non-PostgreSQL databases.

5. **Refresh token rotation** — Each login and refresh creates a new refresh token hash. Only one active session per user is supported. Multi-device session support would require a token store table.

6. **Push notifications / SMS** — Not implemented. Add as a service adapter when the notification provider is chosen.



## Email delivery limitation

Automated email delivery is currently disabled. Registration does not send verification emails, and the forgot-password and resend-verification endpoints do not send messages. These endpoints return explanatory responses instead.

The verification and password-reset endpoints remain available for valid tokens issued through an approved manual or administrative process. Tokens that are issued are hashed before storage and consumed atomically. Password changes, password resets, logout, and account deactivation use the per-user token version to invalidate previously issued access tokens.

## Phase 2 database migration

The additive migration `20261216030000_phase2_email_and_payment_hardening` adds email-verification expiry, the per-user access-token version counter, and a unique index originally intended for Stripe webhook event IDs. The Stripe-related database index is retained for historical schema compatibility; removing the Stripe integration does not require deleting historical records or changing this migration. Do not reset the database.
