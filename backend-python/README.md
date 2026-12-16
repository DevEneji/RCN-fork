# backend-python: Specialist service (Django + DRF)

Internal service called **only by the Express backend**. It owns reports, analytics and
sermon-transcript search. It never talks to browsers and never authenticates end users.

## Quick start

```bash
cd backend-python
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                 # then edit the values
docker compose up -d db              # local Postgres with the `specialist` schema + role
python manage.py migrate
python manage.py runserver 8001      # API docs: http://localhost:8001/internal/v1/docs (DEBUG only)
python manage.py run_jobs            # in a 2nd terminal: the background worker
pytest                               # SQLite (fast). For the full suite on Postgres:
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/church pytest
```

## Try it with sample data

```bash
python manage.py seed_dummy_data            # 5 sample sermons + 5 sample jobs (safe to re-run)
python manage.py seed_dummy_data --reset    # wipe only the seeded rows, then re-create them
python manage.py make_dev_token             # prints a 5-minute token (DEBUG only)
```

The seed command prints the job IDs. Use the token in Swagger (`/internal/v1/docs` → **Authorize**,
paste the token without the word "Bearer") or from PowerShell:

```powershell
$t = python manage.py make_dev_token 2>$null
$h = @{ Authorization = "Bearer $t" }
Invoke-RestMethod -Headers $h "http://localhost:8001/internal/v1/sermons/transcripts/search?q=prayer"
Invoke-RestMethod -Headers $h "http://localhost:8001/internal/v1/analytics/attendance/<job_id_from_seed>"

# Create a new analytics job, then run the worker once and fetch the result:
$body = '{"date_from":"2026-09-01","date_to":"2026-09-30","granularity":"weekly"}'
$job = Invoke-RestMethod -Method Post -Headers $h -ContentType "application/json" -Body $body "http://localhost:8001/internal/v1/analytics/attendance"
python manage.py run_jobs --once
Invoke-RestMethod -Headers $h "http://localhost:8001/internal/v1/analytics/attendance/$($job.data.job_id)"
```

Attendance numbers are **generated** (`analytics/sources.py`). Every analytics result carries
`data_source: {name: "dummy", is_sample: true}` so sample data can never be mistaken for real data.
Tokens last at most 5 minutes by design; run `make_dev_token` again when one expires.

## How Express calls this service

Every request (except `GET /health`) needs `Authorization: Bearer <jwt>`:

```js
// Node/Express side (npm i jsonwebtoken)
const jwt = require("jsonwebtoken");
const token = jwt.sign(
  { sub: req.user.id, role: req.user.role },         // who triggered the call
  process.env.SERVICE_JWT_SECRET,                     // == Django SERVICE_JWT_SECRET
  { algorithm: "HS256", issuer: "church-express", audience: "church-django", expiresIn: "60s" }
);
// Tokens older than 5 minutes (exp - iat) are rejected.
```

Responses use the agreed envelope: `{success, message, data}` / `{success:false, message, error:{code, details?}}`.
Error codes: `VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, METHOD_NOT_ALLOWED, THROTTLED, INTERNAL_ERROR, DB_UNAVAILABLE`.

## Endpoints (all under `/internal/v1`, contract: `docs/openapi-python-service.yml`)

| Method | Path | Status |
|---|---|---|
| GET | `/health` (public, no data) | ✅ |
| PUT | `/sermons/:sermon_id/transcript`: import text / SRT / VTT (idempotent upsert) | ✅ |
| GET | `/sermons/:sermon_id/transcript?language=en` | ✅ |
| GET | `/sermons/transcripts/search?q=&language=&limit=&offset=` | ✅ |
| POST / GET | `/analytics/attendance`, `/analytics/attendance/:job_id` | ✅ works on sample data; real source pending |
| POST / GET | `/reports`, `/reports/:job_id` | 🟡 job API done, handler not built |

Job endpoints return **202 + job_id**; poll the GET endpoint. Send an `Idempotency-Key`
header on POST so retries never create duplicates.

## Data ownership (matches the architecture report)

* Django migrates **only** the `specialist` schema (`sql/001_specialist_schema.sql`). Core tables
  (Prisma) live in `public` and are never touched by Django migrations.
* Django installs no `auth`/`sessions`/`admin` apps, so it creates no extra tables.
* Connect as the restricted `django_service` role. Use the **session pooler or direct** connection
  string for `migrate`; the transaction pooler is fine for the running app.
* Never commit `.env`. Rotate `SERVICE_JWT_SECRET` and the DB password before production.

## Layout

```
common/    service-JWT auth, response envelope, error handler, pagination, health, OpenAPI hooks
jobs/      abstract job model, registry, claim/retry runner, `run_jobs` worker, shared job API views
sermons/   transcripts (+ SRT/VTT parser, search)
reports/   report job model + endpoints          analytics/  analytics job model + endpoints
sql/       one-time DB bootstrap (schema + role)  tests/      pytest suite
```
