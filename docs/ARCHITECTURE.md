# SalesGenie AI — Architecture

## Current implementation

L01-L06 add a read-only owned candidate endpoint, versioned deterministic fit rules, optional model-prioritized factor references, immutable `Qualification` snapshots, and `ReviewItem` decisions. Required industry/region mismatches remain excluded regardless of numeric score. Missing evidence is not inferred from search filters or ICP targets. Qualification fingerprints include lead/company/profile versions and validated ICP content; current-input checks make old approvals stale after edits. Short transactions lock those inputs while persisting. Identical qualification requests reuse the snapshot; identical review retries retain the original timestamp, while conflicting/stale approvals are rejected. A cleared fit gate does not send or approve outreach. Screens are the selected-ICP comparison, lead qualification panel, and `/reviews`.

R01-R02 add owner/profile-scoped `KnowledgeDocument` versions and deterministic `KnowledgeChunk` passages. The source-entry screen is `/knowledge`. Source labels are not fetched URLs or filesystem paths. Saving the same source version/content reuses its document/passages; changed content requires a new version. Passages retain exact offsets into normalized stored source text and preserve Unicode boundaries. Demo facts are explicitly fictional fixtures and are never automatically inserted into a real user's knowledge.

R03 adds a lazy LangChain-compatible MiniLM adapter using installed Transformers.js 3.8.1, a pinned model revision, q8 CPU execution, mean pooling and normalized 384-dimensional vectors. The explicit `embeddings:prepare` CLI can download/repair model weights with progress and a 15-minute timeout; `embeddings:check` only verifies cached operation. Weight size and SHA-256 checks detect interrupted/corrupt cached files. Runtime app calls are offline and do not download or transmit documents. `KnowledgeEmbedding` uses pgvector and keys each chunk by the complete model configuration fingerprint, preserving separate revisions. Indexing checks owner/profile, batches CPU work outside transactions, validates every output before writes, then writes atomically with idempotent upserts and deletion checks. GET/POST `/api/knowledge-documents/:documentId/index` read status or explicitly prepare passages; the UI exposes that action on saved sources. The user completed model preparation, and a real offline check passed with 384-dimensional output from the verified cache. All 89 regular and 22 database tests and the frontend build pass with fake models. Semantic retrieval and LangGraph remain later tasks; browser reviews remain pending.

EX03 provides company details and contact lookup/import through separate routes, controllers, and services. `ContactSearch` snapshots belong to a user and reviewed `Prospect`; cache reuse requires that owner/company and a sufficient requested limit. Positive caches last 24 hours and empty ones one hour. `frontend/src/Contacts.tsx` shows evidence and lets the user import individual reviewed contacts. Imports derive fields from saved evidence, preserve existing leads, and create no duplicates. Opening a page or importing a saved contact makes no provider call.

EX04 adds `EmailVerification` snapshots under the acting user, lead, and exact current email. GET/POST `/api/leads/:leadId/verification` read saved evidence or explicitly request verification. The backend derives the email from the owned lead and rejects client-supplied status/score/email. Completed recognized categories cache for seven days, uncertain/unfamiliar statuses for one hour, and pending for one minute. Only the latest snapshot is eligible, so an expired uncertain result cannot expose an older valid cache. Provider failures retain the prior completed status; HTTP 202 remains pending without polling. An optimistic `updatedAt`/email condition prevents delayed responses from applying after edits, including changes away and back to the same email.

Verification evidence stores status, nullable SMTP checks, deliverability score, request time, and actual provider verification date separately. It does not replace contact discovery confidence or source evidence. Lead details show the distinction between historical Domain Search verification and an explicit verifier result. Catch-all, unknown, and future statuses remain uncertain; verification does not authorize outreach or send messages.

`HunterToolUsage` reserves contact and verification attempts using a short transaction/advisory lock. Each tool defaults to 10 app attempts/month, 3/day app-wide, and 2/day per user, configurable in `.env`; failed/reserved attempts count conservatively. UTC app counters are separate from discovery counters and from Hunter's account credit pool. Cache hits and saved reads reserve nothing. Duplicate in-flight requests coalesce within one backend process. EX02-EX04 browser reviews remain deferred while later independent features have been implemented.

EX02 exposes authenticated company search/history and reviewed-saving routes through separate routes/controllers/services. The backend derives company criteria from an owned profile's selected ICP and limits the screen to three results. Reviewed selections are stored as owner-scoped `Prospect` rows, unique on owner/domain, with source evidence and review time; no contact email is required or imported. `/companies` lists the user's reviewed companies.

Company search caching normalizes criteria and hashes the provider endpoint/criteria. Cache lookup also filters owner/profile/selected ICP, freshness, and a sufficient requested result limit. Positive results expire after 24 hours and empty results after one hour. History stays available after expiry with a stale label. Identical in-flight requests coalesce within one process. An explicit refresh bypasses cached data; opening a page never initiates a provider search. Legacy EX01 snapshots without cache metadata remain readable by their owner but are not assumed to be fresh matching caches.

`DiscoveryUsage` tracks live attempts independently of result count. A short transaction and PostgreSQL advisory lock reserve shared allowance before the external call, so concurrent application processes cannot independently spend the same remaining slot. Defaults are 20 attempts per calendar month, 5 per UTC day app-wide, and 3 per user/day, configurable using the example settings. Reserved/failed attempts count conservatively. Existing live snapshots were backfilled during migration. These are application limits, not an authoritative Hunter balance or billing-cycle reset; activity outside this app is not observed. Cache hits and reviewed saves reserve no new attempt.

Automated checks inject fake Hunter responses. The public app calls Hunter only following explicit search/lookup/verification actions; the developer `hunter:check` command explicitly requests live data and also respects the app allowance. Company research cache/ownership/review/failure tests passed against temporary PostgreSQL records inside a transaction that was rolled back and in the isolated database suite. The full suite also tests concurrent reservations, reviewed contact imports, verification cache/status handling, and lead-edit races.

EX01 adds a Hunter Discover client behind a small interface with injected HTTP transport for tests. It supports a natural-language query or bounded industry, ISO-country, and headcount filters, uses header authentication, disallows redirects, bounds response size/time, and caps requests. Returned domain/name evidence and applied filters are normalized; missing company attributes remain unknown. Raw provider request parameters and credentials are not persisted. Provider errors produce static safe messages.

`company_searches` stores criteria, safe result snapshots, and retrieval times under the acting user, separately from reviewed CRM companies/leads. The `hunter:check` command reads a chosen profile and its selected validated ICP, makes one live request with limit 1, and records evidence without importing contacts. Its profile ID and key are local settings. The user verified live company discovery and valid credentials; live contact/verification browser review remains pending. EX02 provides authenticated search/review routes and a frontend screen. Model-selected tool calling remains future work at G04.

The backend uses separate layers for every feature:

| Folder | Responsibility | Example |
| --- | --- | --- |
| `backend/src/routes/` | HTTP methods, paths, and middleware registration | `auth.routes.ts` |
| `backend/src/controllers/` | Read requests, call services, and send responses | `auth.controller.ts` |
| `backend/src/services/` | Business logic and Prisma queries | `auth.service.ts`, `leads.service.ts` |
| `backend/src/middleware/` | Authentication, origin checks, rate limits, ownership, and errors | `auth.middleware.ts` |
| `backend/src/validators/` | Validate and normalize request fields | `crm.validation.ts` |
| `backend/src/utils/` | Shared HTTP helpers | `session-cookie.ts` |

`app.ts` mounts these pieces; `server.ts` starts the server. Reusable model adapters/prompts are in `services/ai/`. The old combined auth/CRM/ICP route-handler files were replaced. This refactor changes no database tables or migration files.

I03-I05 use the installed LangChain `ChatGroq` integration behind `TextModel`, with a fake implementation injected into automated checks. `src/services/ai/groq.ts` reads backend-only `GROQ_API_KEY` and `GROQ_MODEL`, requests JSON, disables automatic retries, and bounds provider time/tokens. `callModel` adds an outer timeout and character limit. ICP prompts use whitelisted profile fields; validation rejects extra fields, new target industries/regions, changed company size, and malformed output. Rationale and suggested roles require human review. LangGraph is installed but no agent workflow exists yet.

The current review checkpoint is I05. Initial I06 persistence/routes/UI09 and pure L01/L03 scoring helpers were started early and retained at the user's request. They are pending completion/review, with their task boxes left open; no live model or database result has been claimed.

D06-D09 add authenticated lead list/detail/create/update routes with offset pagination (default 20, maximum 100), explicit response fields, normalized manual email input, field errors, duplicate responses, and protected provider metadata. Submitting an email during editing clears previous verification/confidence values. Manual entries use provider `manual`; CSV records remain isolated in evaluation. UI04-UI07 provide list pagination, lead details/evidence, and create/edit forms. D10 adds the `activities` table and `recordActivity`, which checks that a reused idempotency key describes the same action.

I01-I02 add validated business profiles with description, industries, regions, company size, notes, owner, and timestamps. Profile creation takes the owner from the session; reads filter by both ID and owner. UI08 adds create and saved views. The combined CRM/profile migration and live integration checks await PostgreSQL verification. I03 (Groq/LangChain adapter) is the next implementation task and needs a local API key for real calls.

D03 adds a Prisma 7 client with the PostgreSQL adapter, generated from `backend/prisma/schema.prisma`. `backend/src/database.ts` owns the shared client. `npm run db:check --prefix backend` validates the configured URL and executes a read-only connection query. D04 defines API-oriented `Company` and `Lead` models with provider provenance, source evidence, retrieval times, nullable contact attributes, and email verification state. Live database verification and migration application remain pending.

`backend/src/app.ts` defines an Express app with `GET /health`, a 100 KB JSON body limit, and consistent JSON errors for malformed input, unknown paths, oversized bodies, and unexpected errors. `backend/src/server.ts` loads `.env` when present, validates the port, and starts the server on localhost. `backend/evaluation/lead-mapping.ts` maps the reserved CSV fields for evaluation using synthetic test fixtures. HTTP tests check routes and error handling; `backend/test/lead-mapping.test.ts` checks the mapper, and `backend/test/config.test.ts` checks port settings. The repository has separate npm projects in `backend/` and `frontend/`, each with its own dependencies and scripts. The frontend uses React, Vite, React Router, and Tailwind for a responsive overview with routing and a live health check. PostgreSQL models and migrations now include companies, leads, users, and sessions. AU01-AU06 add password/session storage, manager seeding, authentication routes, and the API guard; UI01-UI03 add browser authentication. The Groq adapter is implemented; real model verification and agent workflows remain pending.

## Intended system

AU02-AU06 now provide manager seeding, login/current-user/logout routes, and an authenticated `/api` boundary. The seed is idempotent and preserves an existing password. Login uses an HTTP-only, SameSite=Lax cookie with an eight-hour expiry; production adds Secure and requires HTTPS. Writes require the exact configured `APP_ORIGIN` (local default `http://127.0.0.1:5173`). Login is limited to ten attempts per IP per fifteen minutes and two concurrent password verifications per process. These limits are in memory and reset on restart; a multi-instance deployment needs a shared limiter. Express does not trust forwarded IP headers by default.

The React app checks `/api/auth/me` before displaying the workspace, restores sessions after reload, rechecks on focus and every minute, and clears its user state after logout. UI01-UI03 provide the login form and sign-out control. Automated HTTP checks use an injected store; PostgreSQL integration and browser reviews remain pending. All future CRM routers must be registered after the `/api` session guard and before the final 404 handler.

### Local development decision

The root `compose.yaml` defines PostgreSQL with pgvector, a versioned image, a named data volume, a localhost port, and a health check. Express and React run locally through npm. DB01 verifies the container, and D03 connects the backend.

Use Prisma for relational queries and migrations. Enable pgvector with a SQL migration and use parameterized SQL for vector search. Use a separate database for integration tests. Run migrations before seeding, record applied migrations, and avoid resetting development data during tests.

DB02 defines the `db-test` Compose service with temporary storage, a dedicated database/user, and host port 5434. The `test:db` runner requires an explicit test URL, rejects the development target and URL options, and verifies the database name and user before applying migrations. It deploys migrations twice and runs integration checks using the same synthetic seed service as the development command. Cleanup targets only the suite's synthetic fixtures. Live integration verification remains pending where Docker is unavailable.

Build the React shell in phase 1 and add each feature screen alongside its backend routes. Login, session restoration, logout, and lead CRUD become browser-testable in phase 2; subsequent phases add their own screens. Use a shared API client and a Vite development proxy from the frontend to the backend so session cookies work through the frontend origin. Each UI task includes a user browser checkpoint; phase 8 completes the dashboard and visual polish. Tailwind utilities provide the warm neutral surfaces, dark text, deep teal accent, focused forms, practical tables, and consistent spacing. Support keyboard navigation and narrow screens from the initial shell.

```text
React frontend shell (exists; feature screens planned)
       |
TypeScript HTTP API (minimal foundation exists)
       |
Sales workflow: profile → ICP → candidates → scoring → drafts → simulated replies
       |                         |                         |
       +----- human review ------+-------------------------+
       |
PostgreSQL CRM records + workflow history (planned)
       |
pgvector business-document retrieval for grounded drafts (planned)
```

Use one Node/TypeScript backend for routes, validation, authentication, deterministic business logic, and model/tool adapters. The React frontend uses Vite and React Router; its feature screens are added alongside backend routes. PostgreSQL with pgvector is the selected storage direction: relational tables hold authoritative CRM state, while vector search later retrieves relevant business text. Do not put ordinary lead status or workflow state into embeddings. PostgreSQL setup and extension availability still need verification.

Public registration uses `POST /api/auth/register` and `/register` in the frontend. The route validates email/password, hashes passwords through the existing user service, handles duplicate emails, and returns only safe user fields. Signup redirects to login and does not automatically create a session. Login and registration share a per-IP attempt limiter and a two-operation password-work limit. An optional seed account remains available for development. AU01 stores only session-token hashes with an eight-hour expiry; login/me/logout use the existing HTTP-only cookie flow.

CRM lead reads and writes filter by the session's user ID. The ownership migration adds nullable `leads.owner_id` to preserve existing records without guessing their owner, and makes email/provider-key uniqueness specific to each user. `NULLS NOT DISTINCT` and a partial provider-key index preserve duplicate protection for legacy unowned fixtures. Those existing unowned records are retained but hidden from user-facing lead APIs; new manual leads receive their owner from the session. Business profiles and their ICPs already enforce ownership. Future company search, workflows, reviews, activities, and dashboard endpoints must check the same owner boundary before returning or changing data. Manager is a product label, not a privileged role.

Start the flow as plain functions and explicit data structures. Add LangGraph JS when branching, shared state, retries, and pause/resume for human review are implemented. A graph node should have one clear responsibility and return validated state updates. The preferred LLM provider is Groq's free API tier, with a small local Hugging Face model as an alternative pending hardware and tool-calling checks. Select the exact generation model when implementing the adapter. Use a downloaded Hugging Face embedding model locally. The initial candidate is the quantized ONNX version of `Xenova/all-MiniLM-L6-v2` through Transformers.js, with 384-dimensional embeddings. Confirm retrieval quality before fixing the embedding schema. Keep provider calls behind small adapters so tests can use fixed responses.

The graph must eventually connect all six responsibilities below, including outreach, reply classification, and CRM updates. O06-O08 complete those connections after their services exist. Persist graph checkpoints and run records in PostgreSQL. Starting a run returns its ID promptly; execution continues independently of the HTTP response, with bounded steps/model calls and restart recovery. A resume request references a stored human decision and must be safe to repeat. Record actual tool calls and decisions so the demo can show how agents cooperate.

## Responsibilities and data flow

| Component | Input | Output and responsibility |
| --- | --- | --- |
| BusinessProfileAgent | Submitted business profile | Structured, validated ICP; ask for review if key information is absent. |
| LeadFinderAgent | ICP and Hunter discovery/contact API tools | API-sourced company and contact candidates with evidence for review. |
| QualifierAgent | ICP and candidate | Explainable rule score, category, evidence, uncertainty; use LLM reasoning only where useful. |
| OutreachAgent | Approved lead, business facts, retrieved context | Factual draft and supporting context for human review. |
| ResponseAgent | Simulated reply | Response category or review flag; opt-out signal takes priority. |
| CRMUpdateAgent | Validated decisions and actions | Idempotent CRM and activity updates with traceable outcomes. |
| Optional verifier | Important agent output | Flags unsupported claims or invalid structure when ordinary validation is insufficient. |

The workflow carries the profile, ICP, lead ID, candidate facts, score and explanation, retrieved document references, draft, review decision, response, and current status. The CRM stores durable records; workflow state carries one run's context. An outreach draft must never be interpreted as permission to send. A response marked Unsubscribe updates suppression before any later outreach decision.

## Data model direction

Hunter is the planned primary external provider for `searchCompanies`, `findBusinessContacts`, and `verifyBusinessEmail` LangChain tools. Verify account permissions, supported discovery filters, and credit limits before implementation. Tavily is optional for additional web research. Store available source evidence, provider IDs, retrieval times, verification status, and tool-call history so the frontend can show evidence of live requests. Keep company suggestions separate from validated contacts and preserve unknown contact information. Provider keys stay in the backend. An MCP server is optional for sharing these capabilities with other clients.

The application schema follows API-sourced company and contact records. Company domains are unique; lead email/provider keys are unique within their owner. Missing attributes stay nullable, with evidence/retrieval/verification metadata. Users, sessions, profiles, ICPs, activities, qualifications, reviews, source documents, passages and embedding records are implemented. Drafts, responses, suppression, opportunities and workflow history remain future work. The reserved CSV and mapper stay in isolated evaluation, outside the application CRM.

## Boundaries and operational rules

- API validation checks user input and model-produced structures before database writes or routing.
- Database writes and status transitions are explicit application operations, with an audit trail and retry-safe behavior.
- Lead data and logs should contain only the personal information required for the demo. Fetch application contacts through the external API, and confirm permitted use before isolated dataset evaluation.
- The default workflow previews or simulates outreach. Live email/SMS requires a separate design and explicit approval.
- Tests use deterministic fixtures and mocked LLM/external adapters; evaluation reports identify simulated data.

Architecture is planned unless marked as current above. See [PRD.md](PRD.md) for required behavior and [TASKS.md](TASKS.md) for the order of implementation.

Local origin handling: when `APP_ORIGIN` is unset outside production, writes accept exactly `http://127.0.0.1:5173` or `http://localhost:5173`. An explicit `APP_ORIGIN` remains an exact match. Production does not receive the localhost fallback. Missing and unrelated origins remain blocked.

Business profile navigation opens `/business-profiles`, backed by the owner-filtered, paginated list API. `/business-profiles/new` is explicitly a creation form; saved profiles are reopened by their persisted IDs. Detail refresh loads from PostgreSQL rather than relying on form state.

Profile editing uses owner-filtered PATCH `/api/business-profiles/:profileId` with full profile validation. Edits retain ICP history and clear the selected ICP. DELETE on the same path requires ownership and removes that profile and its ICPs through the existing database cascade; the UI requests explicit confirmation. Editing is available at `/business-profiles/:profileId/edit`.
