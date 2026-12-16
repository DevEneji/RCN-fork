# Python/Django service: scope, parked features and open questions

_Last updated: 31 Oct 2026. Owner: Django developer._

## Decision log
| Date | Decision |
|---|---|
| 31 Oct | **No paid services for now.** Anything needing a paid API is parked (see below) until a budget is decided. |
| 31 Oct | **Subtitle generation removed.** Sermon videos are YouTube embeds and ship with YouTube's own captions. |
| 31 Oct | Django owns only the `specialist` Postgres schema; one restricted role; no Django auth/admin/session tables. |
| 31 Oct | Express→Django auth = short-lived HS256 JWT (iss/aud/exp checked, ≤5 min lifetime). |
| 31 Oct | Attendance sits behind an `AttendanceSource` interface; a deterministic dummy source is the default until the real source is chosen. Only aggregated counts are used (no member names). |
| 31 Oct | Jobs run on a Postgres-backed queue (`run_jobs` worker). No Redis/Celery for the MVP. |

## In scope now (free)
1. Service foundation: auth, envelope, errors, health, OpenAPI. ✅ built
2. Job framework (queue, retries, idempotency). ✅ built
3. Transcript import (text / SRT / VTT exported from YouTube Studio), retrieval, full-text search. ✅ built
4. Attendance analytics (weekly/monthly trends, per department). ✅ built on sample data; swap in the real source later
5. Monthly + departmental reports, PDF and Excel exports, stored in Supabase Storage. ⏳ next

## 🅿️ Parked (needs budget or approval): come back to these
| Feature | Why parked | What it needs when un-parked | Free fallback today |
|---|---|---|---|
| Automatic speech-to-text of sermons | Paid hosted API (per audio minute) or a costly GPU/CPU host; also we hold only a YouTube link, not an audio file | Budget + provider choice (OpenAI Whisper API / Deepgram / AssemblyAI / self-hosted), audio source decision, `ffmpeg` (Docker deploy) | Admin exports captions from YouTube Studio → imported via the transcript endpoint |
| AI sermon summaries / key points | LLM API cost per sermon | LLM provider + key, prompt design, `sermon_summaries` table, `GET /sermons/:id/summary` | Could add a simple extractive (non-AI) summary if wanted |
| AI church-information assistant | LLM cost + privacy review; marked "if approved" in the report | Approval, provider, privacy policy for `ai_conversations`, retrieval design (Postgres FTS or pgvector), abuse/rate limits | None |
| Auto-fetching YouTube captions by video ID | Needs Google Cloud setup / OAuth as video owner, or fragile unofficial scrapers | Verify current YouTube API rules and quota before committing | Manual SRT/VTT import |
| Semantic ("meaning-based") sermon search | Needs embeddings (API cost) | Embedding provider + pgvector | Keyword/stemmed full-text search (built) |

**Removed from scope:** subtitle generation, `media_processing_jobs`, `/internal/v1/media/*`.

## Changes the Express side should know about (report §6.4 / §6.6)
* `POST /api/v1/sermons/:id/transcription-jobs` no longer starts a transcription. It becomes **transcript import**: Express forwards the admin's pasted text or SRT/VTT file to Django `PUT /internal/v1/sermons/:sermon_id/transcript`.
* Internal endpoints **not** being built for now: `sermons/transcriptions` (POST/GET), `sermons/:id/summary`, `media/subtitles`, `media/jobs/:id`, `assistant/query`.
* Added: `PUT …/transcript`, `GET …/transcripts/search`, `GET /health`.

## Open questions for Gabriel (blocking items marked ⛔)
1. ⛔ **How does Django get attendance data?** (a) read-only DB role on a few views, or (b) Express passes the data/paginated endpoint. I recommend (a). Analytics already works on sample data, so only one class (`analytics/sources.py`) changes once decided. Also confirm: do gatherings include department meetings in church-wide totals, or should "church-wide" mean Sunday service only?
2. ⛔ What is the **type of `sermons.id`** (UUID, cuid, integer)? Django stores it as a string; confirm max length.
3. ⛔ Shared secret: how will `SERVICE_JWT_SECRET` be generated and shared securely?
4. Confirm the **list/pagination format** (proposed: `{items, pagination:{total,limit,offset}}`) and error codes.
5. Do departmental reports need member names, or are counts enough? (affects what the read-only views expose)
6. Will Render private networking be available between the two services?
7. Where should generated report files live (Supabase Storage bucket name and access rules)?

## Roadmap
| Week | Goal | Status |
|---|---|---|
| 1 (to 4 Nov) | Foundation, jobs, transcripts + search, tests, OpenAPI | ✅ done in scaffold |
| 2 | Attendance analytics handler | ✅ on sample data; real source pending Q1 |
| 3 | Monthly/department reports → PDF + XLSX → Supabase Storage | ⏳ |
| 4 | Integrate with Express, deployment config on Render, hardening | ⏳ |
| 5 | Buffer, docs, bug fixes | ⏳ |
