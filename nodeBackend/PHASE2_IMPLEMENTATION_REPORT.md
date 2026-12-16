# RCN Anambra NodeBackend — Phase 2 implementation report

## Scope and boundaries

- Updated only the Node/Express backend in this archive.
- Did not include or modify `RCN_FRONTEND`.
- Did not modify the existing Prisma migration or reset/drop any database objects.
- No new runtime package was added. Resend is called through Node.js 20+'s built-in `fetch` API.

## Implemented changes

### 1. Resend transactional email

Files:
- `src/services/email/email.service.js` — centralized Resend HTTP client, HTML/text templates, HTML escaping, bounded request timeout, idempotency keys, safe provider-error logging.
- `src/config/env.js` and `.env.example` — Resend configuration; production startup requires `RESEND_API_KEY` and `EMAIL_FROM`.
- `src/modules/auth/auth.service.js` — sends verification and password-reset emails; adds 24-hour verification expiry; retains one-hour password-reset expiry; adds generic resend-verification behavior.
- `src/modules/auth/auth.controller.js`, `auth.routes.js`, `auth.validation.js` — adds `POST /api/v1/auth/resend-verification`, protected by the existing auth rate limiter and Joi validation.
- `src/docs/openapi.yaml` and `README.md` — documents the endpoint and provider setup.

### 2. Immediate session revocation

Files:
- `prisma/schema.prisma` — adds `User.tokenVersion` with default `0`.
- `src/modules/auth/auth.service.js` — access JWTs include the user's token version; logout, password reset and password change increment it.
- `src/middleware/authenticate.js` — rejects access tokens whose version no longer matches the database.
- `src/modules/users/users.service.js` — account deactivation clears the refresh hash and increments the token version.

Existing access tokens without a `tokenVersion` claim are treated as version `0`, matching the migration default. They remain valid until expiry unless a revocation action increments the user's version.

### 3. Payment/webhook hardening

Files:
- `src/modules/donations/donations.service.js` — validates Stripe Checkout mode, donation ID, amount and currency; supports completed, expired and asynchronous Checkout payment events; only paid sessions complete donations; atomically updates payment and donation state; stores a minimal audit payload; handles duplicate event IDs; attempts to expire orphaned Checkout Sessions when local persistence fails; converts currency amounts using Stripe's zero-decimal currency rules.
- `prisma/schema.prisma` — makes `PaymentTransaction.providerEventId` unique.
- `prisma/migrations/20261216030000_phase2_email_and_payment_hardening/migration.sql` — adds the database unique index and aborts if duplicate non-null event IDs exist.
- `src/docs/openapi.yaml` and `README.md` — documents the actual Checkout webhook event set.

### 4. Authorization and consistency

Files:
- `src/modules/departments/departments.service.js` and `departments.controller.js` — department heads see only their assigned department in list/detail operations.
- `src/modules/users/users.service.js` and `users.controller.js` — administrators cannot activate/deactivate accounts at an equal or higher role level; SUPER_ADMIN can manage all roles.
- `src/modules/contact/contact.service.js` and `contact.controller.js` — database uniqueness races for department join requests return a conflict response.

## Added/updated regression tests

New test files:
- `tests/unit/email.service.test.js`
- `tests/unit/payments.webhook.test.js`
- `tests/unit/user-status-authorization.test.js`
- `tests/unit/authenticate-token-version.test.js`
- `tests/unit/error-url-redaction.test.js`

Updated test files:
- `tests/unit/auth.service.test.js`
- `tests/unit/department-scope.test.js`

The repository now contains 13 Jest test files and 80 `it()` test cases. This is the expected local test count; it has not been represented as passing in this packaging environment.

## Additive database migration

Migration: `20261216030000_phase2_email_and_payment_hardening`

Adds:
- `users.emailVerifyTokenExpiry TIMESTAMP(3)`
- `users.tokenVersion INTEGER NOT NULL DEFAULT 0`
- unique index `payment_transactions_providerEventId_key`

Before applying, run:

```sql
SELECT "providerEventId", COUNT(*)
FROM "node_backend"."payment_transactions"
WHERE "providerEventId" IS NOT NULL
GROUP BY "providerEventId"
HAVING COUNT(*) > 1;
```

If this returns any rows, stop and reconcile them before applying the migration. The migration includes its own guard and will fail rather than silently discard/alter duplicate event history.

## Local verification status

Passed in the packaging environment:
- `node --check` across all JavaScript files in `src`, `tests`, and `prisma`.
- OpenAPI YAML parsing: 50 paths, 78 operations, no missing or duplicate operation IDs.
- Textual schema/migration consistency checks.
- ZIP integrity check.

Not run in the packaging environment:
- Jest test execution.
- ESLint.
- Prisma CLI schema validation/client generation/migration application.

The archive intentionally excludes `node_modules`; npm registry access in the packaging environment failed with DNS `EAI_AGAIN`. Run the commands below locally before merging/deploying.

## Local commands (PowerShell)

From the `nodeBackend` directory:

```powershell
npx prisma validate
npm run db:generate
npm test
npm run lint
```

After running the duplicate-event SQL preflight and confirming it returns no rows, apply the committed migration:

```powershell
npm run db:migrate:prod
npx prisma migrate status
```

For a development database, `npm run db:migrate` can be used instead of `npm run db:migrate:prod`. Do not run `npm run db:reset`.

## Configuration

Set these in the local `.env` (never commit it):

```env
RESEND_API_KEY=re_your_secret_key
EMAIL_FROM="Church App <noreply@your-verified-domain.com>"
EMAIL_REPLY_TO=help@your-verified-domain.com
APP_URL=https://your-api-domain.com
FRONTEND_URL=https://your-frontend-domain.com
```

Verify the sender domain in Resend and configure the DNS records Resend provides before expecting production delivery. Do not paste the API key into source control or chat.

## Deliberately unchanged / remaining decisions

- Email verification is not yet required for login. Enabling this policy requires a separate rollout decision because existing users may be unverified.
- Legacy verification links created before hashed-token storage will not work; users can request a fresh link through `/api/v1/auth/resend-verification`.
- Foreign-key constraints for legacy ID-only fields remain deferred pending a data audit and a separate additive migration.
- Stripe live keys, webhook secret, live webhook endpoint, and the production Resend sender domain still need to be configured by the deployment owner.
- Donation receipt/marketing notifications are not automatically sent in this phase; the Resend service is centralized so those workflows can be added without coupling the modules to the provider.
