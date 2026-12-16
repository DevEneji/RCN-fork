# Security patch notes

## Implemented

### Authorization and privacy
- Public detail lookups for events, announcements and sermons now apply publication/expiry visibility rules; PASTOR, ADMIN and SUPER_ADMIN retain access.
- Sermon transcript retrieval checks the visibility of its parent sermon.
- Confidential prayer requests are visible only to PASTOR, ADMIN and SUPER_ADMIN. Workers can still list non-confidential requests.
- Department membership management is scoped to the department head's assigned profile. PASTOR/ADMIN/SUPER_ADMIN retain cross-department access.
- Roster listing, retrieval, creation and update are scoped to the department head's assigned department.
- Department join-request listing and status changes are scoped to the department head's department(s).

### Authentication and account handling
- Email-verification and password-reset tokens are stored as SHA-256 hashes rather than plaintext.
- Refresh-token rotation uses a conditional `updateMany` compare-and-swap so concurrent use of the same refresh token cannot both rotate successfully.
- Password changes clear outstanding reset tokens and expiry values.
- Deactivating an account clears its stored refresh-token hash.
- Reset URLs now use `FRONTEND_URL`; verification URLs continue to use backend `APP_URL`.
- Password-reset tokens are no longer written to application logs.

### Payments
- Checkout success/cancel URLs must use an origin in `CORS_ORIGINS`.
- Anonymous donations no longer persist donor identity or pass donor email to Stripe.
- A Stripe webhook is no longer acknowledged when Stripe is not configured.
- Completed checkout events require a paid session and matching transaction amount/currency/donation reference.
- Completed and expired events claim the pending transaction with a conditional update inside a database transaction; transaction and donation states are updated together. Expired events now update the payment transaction too.
- If a matching transaction is not yet available, the webhook returns a server error so Stripe can retry rather than acknowledging an unprocessed event.

### Forms, uploads and operations
- Contact submission endpoints now have Joi validation and a dedicated public-form rate limiter.
- Department join requests resolve department names from the database and reject inactive/nonexistent departments.
- Avatar storage now resolves to the same directory served by Express. Avatar uploads are capped at 5 MB and checked against file signatures after upload.
- Invalid explicit profile IDs now return 404 instead of falling back to updating the current user's profile.
- Member numbers use a random 48-bit suffix instead of count-based numbering. Member creation and optional department assignment are now in one database transaction; assignment errors are no longer silently ignored.
- Morgan request logging and centralized error logging strip query strings (including verification/reset tokens); the referrer is also query-stripped. Pino redaction covers authorization, password, reset/verification token and provider-secret fields.
- Swagger UI is disabled in production unless `EXPOSE_API_DOCS=true`.
- Database seeding is blocked when `NODE_ENV=production`.
- `.env.example` now documents `DIRECT_URL`, `FRONTEND_URL`, and the dedicated `node_backend` Prisma schema.

## Important deployment and migration notes
- The User table has no email-verification expiry column. Verification tokens are hashed now, but time-based expiry still requires an additive Prisma migration and a deployment decision.
- Existing plaintext verification/reset tokens created before this patch will not match the new hash lookup. Any outstanding links issued before deployment will need to be requested again. Existing user passwords and refresh-token hashes are not changed by this patch.
- `providerEventId` is not declared unique in the current Prisma schema. The conditional transaction-status claim prevents duplicate concurrent processing for a given pending transaction, but a future migration adding a unique constraint and dedicated webhook-event ledger would provide stronger long-term audit guarantees.
- SMTP delivery is still not implemented; registration and password-reset flows continue to return development links only in development mode. Configure a mail provider before production use.
- Production `CORS_ORIGINS` must include the exact frontend origin used in Stripe Checkout success/cancel URLs. Set `FRONTEND_URL` to the deployed frontend base URL.
- Foreign-key constraints for existing legacy ID fields require a data audit and a separate additive Prisma migration.

## Validation status
- All JavaScript source, test and seed files pass `node --check`.
- OpenAPI YAML parses as OpenAPI 3.0.3 with 49 paths, 77 operations, 77 unique operation IDs, 12 schemas and no undefined schema references.
- Jest and ESLint could not be executed in this environment because `npm ci` could not download packages from the npm registry (DNS `EAI_AGAIN`). Run them locally after installing dependencies.
- No Prisma schema or migration files were changed. No frontend files were included or modified.

## Phase 2 implementation (2026-12-16)

### Resend transactional email
- Added a centralized Resend HTTP API adapter using Node.js built-in `fetch`; no extra runtime dependency is required.
- Registration sends an email-verification message. Verification tokens expire after 24 hours and are consumed with a conditional database update.
- Added `POST /api/v1/auth/resend-verification` with a generic response to reduce account enumeration.
- Password-reset messages are sent through Resend; reset links expire after one hour and token consumption is atomic.
- Access JWTs carry a per-user token version. Logout, password reset/change, and account deactivation increment it, immediately invalidating previously issued access tokens.
- Email HTML escapes interpolated values, provider error bodies and secrets are not logged, and sends use deterministic idempotency keys per recipient/token.
- Production startup now requires `RESEND_API_KEY` and `EMAIL_FROM`. Configure a verified sender domain in Resend.

### Payment hardening
- Stripe webhook event IDs now have a database unique constraint, with a migration preflight that aborts if legacy duplicate event IDs exist.
- Supports Checkout completion, delayed-payment success/failure and expiration events; only paid sessions can complete a donation.
- Validates Checkout mode, donation reference, amount and currency against the recorded payment transaction.
- Donation and payment transaction status updates remain atomic; duplicate webhook IDs are safely acknowledged.
- Stores a minimal reconciliation payload rather than the entire Stripe event/customer payload.
- If a Checkout Session is created remotely but cannot be recorded locally, the service attempts to expire the orphaned session and remove the pending donation.
- Stripe minor-unit conversion handles zero-decimal currencies as documented by Stripe; NGN remains a two-decimal currency.

### Authorization and data integrity
- Department heads are scoped to their own department when listing or retrieving department details.
- Admins cannot activate/deactivate accounts with equal or higher role privilege; SUPER_ADMIN retains full account-status administration.
- Department join-request uniqueness races are converted into a conflict response instead of an unhandled database error.

### Additive migration
- `prisma/migrations/20261216030000_phase2_email_and_payment_hardening/migration.sql` adds `users.emailVerifyTokenExpiry`, `users.tokenVersion` (default 0), and a unique index on `payment_transactions.providerEventId`.
- No data is dropped or reset. Run the duplicate-provider-event preflight SQL at the top of the migration before deploying it.

### Verification limitations
- All JavaScript files pass `node --check` and the OpenAPI YAML parses with 50 paths.
- Jest, ESLint and Prisma schema validation could not be run in the packaging environment because dependencies are not installed and npm registry access failed with DNS `EAI_AGAIN`. Run the provided tests and lint locally after dependencies are available. Do not consider the new tests passing until the local run confirms it.
- No frontend files were included or changed. No existing migration was modified.

### Remaining deployment decisions
- Email verification is not yet enforced as a login prerequisite. Enabling that policy should be a deliberate rollout because existing accounts may be unverified and legacy verification links predate hashed tokens/expiry.
- Existing unexpired verification links issued before the previous token-hashing change will not work; users should request a new link using `/auth/resend-verification`.
- Foreign-key constraints for legacy ID-only columns still require a separate data audit and additive migration.
- Stripe live-mode credentials, webhook endpoint/secret, and verified Resend sender domain must be configured in production.
