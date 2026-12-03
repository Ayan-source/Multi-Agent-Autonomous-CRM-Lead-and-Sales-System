# SalesGenie AI: implementation checklist

**Project:** A sales manager enters a business profile, reviews an AI-generated ideal customer profile (ICP), finds and qualifies leads, reviews outreach drafts, simulates replies, and sees the CRM record and dashboard update.

**Stack:** Node.js + Express + TypeScript API, PostgreSQL, React + Tailwind frontend (PERN). LangChain JS handles model prompts and structured ICP generation; retrieval tools are planned. LangGraph JS will coordinate the multi-step workflow. Both libraries are installed; the graph workflow is not implemented yet.

**Data sources:** The application fetches leads through Hunter. The supplied CSV is reserved for an isolated evaluation workflow. Synthetic API-shaped fixtures support development and automated tests. Company and contact schemas follow the provider's available data, preserving missing fields.

**Docker decision:** Run PostgreSQL with pgvector using the root `compose.yaml`. Run Express and React locally with npm.

**Status:** `[x]` completed; `[ ]` still to do. **DB01 is verified by the user: container health, pgvector availability, and persistence passed.** The raw LeadsBlue CSV is reserved for evaluation and ignored by Git, with permitted use still to be confirmed. Development checks use synthetic API-shaped fixtures.


**Frontend rule:** Build each screen alongside its backend feature. Keep **Your browser test** instructions and unchecked user verification boxes with each feature. Automated checks run during implementation; the user reviews working screens at the agreed checkpoints rather than every small code change. See the current implementation agreement below.

**Visual direction:** A compact CRM workspace with warm neutral backgrounds, dark readable text, one deep teal accent, clear typography, subtle borders, and generous spacing. Use practical tables, focused forms, and a simple sidebar. Keep login uncluttered. Avoid decorative gradients, glass effects, oversized cards, and invented analytics. Forms need labels, keyboard focus, responsive layouts, and useful loading/error/empty states. Use Tailwind utilities for layout and visual styles, with only small base CSS rules. Establish these choices in C02 and reuse them throughout.

**Browser commands:** Run `npm run dev --prefix backend` in one terminal and `npm run dev --prefix frontend` in another terminal. Open <http://127.0.0.1:5173>. Use `npm run build --prefix frontend` to check each frontend task before review. Database-backed screens also need `docker compose up -d db`. Each phase below includes the shared commands and its manual test sequence.

**Ownership rule:** Pass the acting user ID through every future company-search/import, workflow, knowledge, review, outreach, activity, and dashboard service. Check ownership before reading or writing CRM state; never accept the owner ID from the request body.

## How to use this file

Each **ID is a commit checkpoint**. Complete its implementation checkboxes, run automated checks, update `progress.md`, and commit the mini task. Leave unperformed user verification unchecked. Do not mark a whole task complete merely because the code exists. Phase commands at the end of each phase are a final check after its IDs are complete. Commands marked **planned** need their npm scripts created in the named task; they cannot run yet.

**Current implementation agreement:** The user deferred earlier browser reviews and asked to keep working sequentially while away. Continue implementation and cross off validated tasks. Leave browser reviews and blocked commands pending here. When a command is blocked, stop dependent work and continue independent tasks where possible. Git operations remain deferred. Make no live provider calls without an explicit request.

**Provider and command rules:** Mock Hunter/Groq in automated tests. Make no live provider calls without an explicit user request. Git operations and GitHub commands are deferred until the user asks. If another required command is blocked, record the exact command and stop dependent work; continue independent tasks where possible while the user is away. Resume dependent work after the user resolves the command. Never mark blocked commands or unperformed reviews as passed.

**GitHub rule (currently deferred at the user's request):** Resume Git operations/commands only when requested. The normal convention is to commit each completed mini task locally; the user pushes manually. Never claim a commit succeeded when blocked. Keep progress entries to one short result and any blocker.

Current commands (from the repository root):

```powershell
Push-Location .\backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
Pop-Location
Push-Location .\frontend
npm install
Pop-Location
npm run dev --prefix backend       # Express API
npm run dev --prefix frontend      # React app, in a second terminal
npm test --prefix backend          # Build, then run API tests
npm run check --prefix backend     # Backend TypeScript check
npm run build --prefix backend    # Compile API to backend/dist/
npm run build --prefix frontend   # Build React app
```

The backend development script uses Node's watch mode and runs the TypeScript source directly.

## Backend structure checkpoint: RF01 [x]

- [x] Separate auth, leads, business profiles, ICP, and health routes from controllers.
- [x] Put reusable business logic and Prisma queries in services.
- [x] Separate authentication, origin, rate-limit, ownership, and error middleware.
- [x] Move validation/helpers into validators and utils; update imports and task references.
- [x] Compile the backend, pass all 37 regular tests, and smoke-check native TypeScript health/auth protection.
- [x] Rerun database integration tests after the refactor (all tests passed, confirmed by user).
- [x] User accepted the separate backend layers; regression suite passed.

**Commands after RF01 (repository root):**

```powershell
npm test --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
npm run dev --prefix backend
```

Check `backend/src/routes/auth.routes.ts` ? `backend/src/controllers/auth.controller.ts` ? `backend/src/services/auth.service.ts`. After review, stage the refactor and run `git commit -m "RF01: separate backend routes controllers services and middleware"`; push manually with `git push`.

## OR01: Local frontend origin fix [x]

- [x] Allow the exact localhost:5173 and 127.0.0.1:5173 origins when APP_ORIGIN is unset in development.
- [x] Keep explicit APP_ORIGIN and production checks restricted; reject unknown or missing origins.
- [x] Pass 41 regular tests and HTTP origin smoke checks.
- [x] User verifies sign-in after restarting the backend (confirmed by user).

**Commands after OR01:**

```powershell
# Stop the running backend with Ctrl+C, then restart it:
npm run dev --prefix backend
```

Open http://127.0.0.1:5173/login or http://localhost:5173/login. If APP_ORIGIN is explicitly set in backend/.env, use that exact browser origin without a trailing slash. After verification, stage this task and run `git commit -m "OR01: fix default local frontend origin handling"`, then push manually with `git push`.

## Phase 0: Project and dataset audit

**Goal:** Know what was supplied and which data can be used.

### A01: Inspect the starting project [x]

- [x] Read the proposal and project instructions.
- [x] List existing files, runtime, and missing services.
- [x] Record a practical implementation order.

**Acceptance:** A short project audit identifies the current code and gaps.

### D01: Inspect the supplied dataset [x]

- [x] Record the actual CSV header, row count, missing values, and duplicate counts.
- [x] Record privacy and license limits without copying contacts into documentation.
- [x] Ignore the raw CSV in Git.

**Acceptance:** `docs/DATASET_AUDIT.md` contains the observations and the unresolved license.

### D02: Map one evaluation dataset row [x]

- [x] Define evaluation-only `LeadInput` from the five observed fields, in `backend/evaluation/lead-mapping.ts`.
- [x] Trim values, normalize email, and keep missing industry as unknown.
- [x] Return field-level errors for unusable data.
- [x] Test with synthetic valid and invalid rows.

**Acceptance:** The mapper does not invent company or domain data; its tests pass.

**Phase check (available now):**

```powershell
npm test --prefix backend
git check-ignore globalb2bdataset.csv
```

## Phase 1: Express foundation

**Goal:** A normal npm-based Express API starts, builds, and can be checked.

### F01: Minimal API [x]

- [x] Create `backend/src/app.ts` and `backend/src/server.ts`.
- [x] Add `GET /health` returning `{"status":"ok"}`.
- [x] Add an HTTP route test.

**Acceptance:** The health request returns HTTP 200 and the expected JSON.

### F02: Project documents [x]

- [x] Add product requirements, architecture, roadmap, task list, and progress log.
- [x] Link them from the README.

**Acceptance:** A new developer can find the goal, stack, tasks, and current status.

### F03: Express and TypeScript setup [x]

- [x] Add Express and TypeScript dependencies and `package-lock.json`.
- [x] Configure `tsconfig.json` and npm scripts.
- [x] Replace the temporary native HTTP server with `express()` and `app.listen()`.
- [x] Compile and run the route and mapper tests.

**Acceptance:** `npm run check --prefix backend`, `npm run build --prefix backend`, and `npm test --prefix backend` pass (4 tests).

### F04: Configuration validation [x]

- [x] Add `backend/.env.example` with a placeholder `PORT`; load local `.env` settings when present.
- [x] Validate `PORT` as a whole number from 1 through 65535; report invalid values clearly at startup.
- [x] Keep actual settings outside Git; test default, valid, and invalid port values.

**Acceptance:** Valid settings start the API; invalid settings give a clear error. Checks pass for default port 3000, a custom valid port, and invalid values.

### F05: Request parsing and API errors [x]

- [x] Add JSON parsing with a 100 KB limit and consistent `{ error: { code, message } }` responses.
- [x] Return clear 404 for unknown routes and safe 500 responses without internal error details.
- [x] Test malformed JSON, an oversized body, an unknown route, and an unexpected error.

**Acceptance:** Malformed JSON returns 400, oversized bodies return 413, unknown paths return 404, and unexpected errors return a generic 500. All four HTTP checks pass.

### C02: React frontend and visual foundation [x]

- [x] Create a `frontend/` React + TypeScript app with its own npm scripts.
- [x] Add routing, a shared API client, and a development proxy forwarding `/api` and `/health` to Express with session cookies.
- [x] Configure Tailwind and define typography, color, spacing, button, input, and layout styles from the visual direction.
- [x] Show a simple API connection status using the real health route.

**Acceptance:** The frontend builds with Tailwind and its development proxy reaches Express. The browser review is pending.

**Your browser test:** Open the frontend, confirm the API status, resize to a phone width, and tab through the controls. Stop Express and confirm a useful connection error appears. Review the visual style before more screens are added.

**Phase check:**

```powershell
Push-Location .\backend
npm install
Pop-Location
Push-Location .\frontend
npm install
Pop-Location
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
# Start each dev command in a separate terminal and open http://127.0.0.1:5173.
# Check API status, retry, disconnected state, keyboard focus, mobile layout, and unknown route.
```

## Phase 2: PostgreSQL, leads, and authentication

**Goal:** A manager can sign in and work with stored demo leads.

**Order:** DB01 -> D03-D05 -> DB02 -> AU01-AU03 -> UI01 -> AU04 -> UI02 -> AU05 -> UI03 -> AU06 -> D06 -> UI04 -> D07 -> UI05 -> D08 -> UI06 -> D09 -> UI07 -> D10. Use this order rather than task numbering. Each UI task immediately exercises the preceding route; AU06 protects all lead routes before they are added.

### DB01: Docker database [x]

- [x] Confirm Docker and Compose are installed.
- [x] Add `compose.yaml` with a `db` service using an explicitly versioned pgvector/PostgreSQL image.
- [x] Configure a local development password, a localhost database port, a named data volume, and a database health check.
- [x] Document start, status, logs, and stop commands.
- [x] Verify the container becomes healthy, pgvector is available, and data survives a stop/start cycle (confirmed by user).

**Acceptance:** Container becomes healthy and a test record survives a stop/start cycle.

```powershell
docker compose up -d --wait db
docker compose exec -T db psql -U salesgenie -d salesgenie -v ON_ERROR_STOP=1 -c "SELECT name, default_version FROM pg_available_extensions WHERE name = 'vector'; CREATE TABLE IF NOT EXISTS db01_smoke_check (id integer PRIMARY KEY); INSERT INTO db01_smoke_check VALUES (1) ON CONFLICT DO NOTHING;"
docker compose stop db
docker compose up -d --wait db
docker compose exec -T db psql -U salesgenie -d salesgenie -v ON_ERROR_STOP=1 -c "SELECT id FROM db01_smoke_check;"
```

Expect a `vector` version and a row with `id = 1`. After verification, drop `db01_smoke_check` and stop the service if you are finished.

### D03: Connect PostgreSQL [x]

- [x] Set up Prisma with the PostgreSQL adapter and add `DATABASE_URL` to `backend/.env.example` using the Docker host port.
- [x] Create one shared Prisma client in the backend.
- [x] Add a read-only `db:check` script and a clear error for a bad URL.
- [x] Verify a successful live connection with Docker PostgreSQL running (confirmed by user).

**Acceptance:** The check connects to a local database and rejects an invalid URL.

```powershell
docker compose up -d --wait db
npm run db:validate --prefix backend
npm run db:check --prefix backend
```

Expect `Database connection OK.` before marking D03 complete.

### D04: Create the leads table [x]

- [x] Define API-oriented company and contact models with provider identity, optional provider key, evidence, retrieval times, and missing-field support, then generate a Prisma migration.
- [x] Add unique source keys and normalized emails, preserving unknown industry.
- [x] Add `db:migrate`, `db:status`, and a SQL verification script that rolls back its check records.
- [x] Apply the prepared migrations to Docker PostgreSQL and confirm the tables exist (verified directly).
- [x] Run the duplicate insert checks in `prisma/checks/leads.sql` (confirmed by user).

**Acceptance:** Migration succeeds on an empty database and duplicate handling is clear.

```powershell
npm run db:migrate --prefix backend
npm run db:status --prefix backend
Get-Content .\backend\prisma\checks\leads.sql | docker compose exec -T db psql -U salesgenie -d salesgenie -v ON_ERROR_STOP=1
```

Expect `Lead checks passed`. In pgAdmin, refresh `salesgenie → Schemas → public → Tables` to see `leads`.

### D05: Seed synthetic API-shaped development records [x]

- [x] Make tiny synthetic Hunter-shaped company and contact fixtures, labeled as synthetic.
- [x] Validate provider-shaped input through an application mapper before writing it. Keep the CSV mapper in the evaluation workflow.
- [x] Add transactional `db:seed` with duplicate skipping and inserted/rejected counts.
- [x] Add `db:seed:preview` to validate fixtures without database writes.
- [x] Run the real seed twice against migrated Docker PostgreSQL and confirm the second run inserts zero duplicates (confirmed by user).

**Acceptance:** Synthetic development records can be queried and rerunning does not duplicate them. The application demo fetches real records through the API. The reserved CSV stays in evaluation.

```powershell
npm run db:seed:preview --prefix backend
# After PostgreSQL is running and db:migrate has succeeded:
npm run db:seed --prefix backend
npm run db:seed --prefix backend
```

The preview reports 2 companies, 3 valid leads, and 0 rejected contacts. On an empty migrated database, the first seed inserts these records, and the second reports 0 inserted leads and 3 existing leads skipped. In pgAdmin, inspect `companies` and `leads` and confirm `provider = synthetic`.

### DB02: Database integration test setup [x]

- [x] Configure the `db-test` Compose service on port 5434, with its own user, database, and temporary storage.
- [x] Add `TEST_DATABASE_URL`, a guarded test Prisma configuration, and a `test:db` runner.
- [x] Add migration reruns, shared synthetic seed checks, duplicate rejection, rollback, and scoped cleanup to the integration suite.
- [x] Validate database URL isolation with checks that run without PostgreSQL.
- [x] Run the PostgreSQL integration suite with Docker available and confirm the live results (all tests passed, confirmed by user).

**Acceptance:** Database tests are repeatable and cannot reset the development database.

```powershell
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
```

Set `TEST_DATABASE_URL` from `backend/.env.example`. The runner accepts only the dedicated test user/database on `127.0.0.1:5434` and checks server identity before applying migrations. It applies migrations twice and runs fixture tests with scoped cleanup. The test service uses temporary storage that is cleared when it stops. Integration tests live under `backend/test/database/` and run through `test:db`.

### AU01: User and session tables [x]

- [x] Add the `users` and `sessions` migration with normalized-email, token-hash, expiry, and cascade constraints.
- [x] Add password hashing, email normalization, and session create/lookup/delete helpers; store only password/token hashes.
- [x] Add unit tests and isolated PostgreSQL integration tests for account creation, session lookup, expiry, deletion, and cascade cleanup.
- [x] Apply the migration and run the integration tests against the isolated Docker test database (confirmed by user).

**Acceptance:** Expired and deleted sessions cannot identify a user.

```powershell
npm test --prefix backend
npm run db:validate --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
```

The PostgreSQL checks target only `salesgenie_test` on port 5434. AU01 adds storage helpers only; login routes and the browser check are AU03/UI01.

### AU02: Seed one manager [x]

**Optional development helper:** Ordinary users register through REG01/UIREG01. The seeded manager is a normal user account.

- [x] Add `auth:seed` reading the initial password from an environment variable.
- [x] Hash the password and insert one manager email.
- [x] Make reruns safe and keep the password out of logs/Git.

**Acceptance:** One manager exists after repeated seed runs.

- [x] Complete live PostgreSQL/browser verification (confirmed by user).

**Commands after AU02 (repository root):**

```powershell
# Set MANAGER_EMAIL and MANAGER_PASSWORD in backend/.env first (12-128 character password).
docker compose up -d --wait db
npm run db:migrate --prefix backend
npm run auth:seed --prefix backend
npm run auth:seed --prefix backend
git diff -- backend/src/auth-seed.ts backend/src/services/users.service.ts backend/package.json backend/.env.example
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "AU02: seed manager account"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### AU03: Login [x]

- [x] Add `POST /api/auth/login` accepting email and password.
- [x] Verify the hash and create a server-side session.
- [x] Set an HTTP-only session cookie; return a generic error for invalid credentials.
- [x] Test success, wrong password, missing fields, and cookie properties.

**Acceptance:** Correct credentials produce a usable session; other requests do not.

- [x] Complete live PostgreSQL/browser verification (confirmed by user).

**Commands after AU03 (repository root):**

```powershell
npm test --prefix backend
npm run dev --prefix backend
# Keep this terminal running. Test login through UI01 below.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "AU03: add login route"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### UI01: Login screen [x]

- [x] Build `/login` with labeled email/password fields and a single sign-in action.
- [x] Connect to the login route; show validation, submitting, and invalid-credential states.
- [x] Show a minimal signed-in landing screen after success.

**Acceptance / Your browser test:** Try empty fields, wrong password, and correct credentials. Errors must be readable; success opens the signed-in screen. Refresh/session behavior follows in UI02.

- [x] Complete the browser review described above (confirmed by user).

**Commands after UI01 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix frontend
# Backend must also be running. Open http://127.0.0.1:5173/login
# Try empty inputs, wrong password, then the seeded manager credentials.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "UI01: add login screen"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### AU04: Current session [x]

- [x] Add `GET /api/auth/me`.
- [x] Look up the session from the cookie and return safe manager fields.
- [x] Test valid, missing, expired, and deleted sessions.

**Acceptance:** Invalid sessions return 401.

- [x] Complete live PostgreSQL/browser verification (confirmed by user).

**Commands after AU04 (repository root):**

```powershell
npm test --prefix backend
# With both dev servers running, sign in and open http://127.0.0.1:5173/api/auth/me
# Expect only user id/email; in a private window expect 401.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "AU04: restore current session"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### UI02: Restore and protect browser sessions [x]

- [x] Call `/api/auth/me` on app load and show a short session-loading state.
- [x] Add the protected workspace layout and redirect expired sessions to login.

**Acceptance / Your browser test:** Log in and refresh: stay signed in. Open a protected URL in a private window: return to login without showing CRM data.

- [x] Complete the browser review described above (confirmed by user).

**Commands after UI02 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix frontend
# Sign in, refresh, then open / in a private window and confirm the login redirect.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "UI02: protect browser workspace"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### AU05: Logout [x]

- [x] Add `POST /api/auth/logout`.
- [x] Delete the server-side session and clear the cookie.
- [x] Test that the old cookie fails on `/api/auth/me`.

**Acceptance:** Logout immediately revokes access.

- [x] Complete live PostgreSQL/browser verification (confirmed by user).

**Commands after AU05 (repository root):**

```powershell
npm test --prefix backend
# Use Sign out in the frontend, then reopen /api/auth/me: expect 401.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "AU05: revoke sessions on logout"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### UI03: Logout control [x]

- [x] Add logout to the workspace navigation.
- [x] Call the logout route, clear user/cached CRM state, and return to login.

**Acceptance / Your browser test:** Log out, refresh, and use browser Back. Protected data must remain inaccessible; signing in again must work.

- [x] Complete the browser review described above (confirmed by user).

**Commands after UI03 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix frontend
# Sign out, refresh, press Back, then sign in again.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "UI03: add sign-out control"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### AU06: Protect CRM routes [x]

- [x] Add an Express session middleware for `/api/leads` and future CRM routes.
- [x] Keep `/health` public; register the guard before adding D06-D10 routes.
- [x] Add login attempt limiting and cookie settings for local versus hosted use; validate request origin for cookie-authenticated writes.
- [x] Test anonymous and authenticated calls.

**Acceptance:** Anonymous CRM requests return 401.

- [x] Complete live PostgreSQL/browser verification (confirmed by user).

**Commands after AU06 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
npm run build --prefix frontend
# Anonymous GET /api/leads must return 401.
# Signed-in GET /api/leads currently returns 404 because D06 is still pending.
# Writes require Origin matching APP_ORIGIN; production uses Secure cookies over HTTPS.
```

**Commit checkpoint:** Inspect `git diff` and stage only this task's changes, then run `git commit -m "AU06: protect API routes"`. Commit writes are blocked in the agent environment. Push manually after review and successful checks using `git push`.

### OWN01: User-owned CRM leads [x]

- [x] Add a migration for lead ownership and per-user email/provider-key uniqueness.
- [x] Filter list, detail, creation, and updates by the authenticated user; reject injected owner IDs.
- [x] Preserve existing unowned fixtures without exposing them through user lead routes.
- [x] Add integration tests for cross-user read/edit denial and the same email in two users' CRMs.
- [x] Apply the ownership migration to development PostgreSQL (applied and verified directly during lead-creation troubleshooting).
- [x] Run the updated integration suite for registration and per-user lead isolation (all tests passed, confirmed by user).

**Acceptance:** User B cannot list, read, or edit user A's leads. Both users can independently save the same contact email. Duplicate emails within one account return 409.

**Commands after OWN01 (repository root):**

```powershell
docker compose up -d --wait db
npm run db:migrate --prefix backend
npm run db:status --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
```

Older unowned demo/manual records remain in PostgreSQL but are hidden from user APIs. No owner is guessed or assigned automatically. A new account starts empty. After successful checks/review, stage this task's changes and commit with `git commit -m "OWN01: isolate CRM leads by user"`; push manually with `git push`.

### REG01: Public registration API [x]

- [x] Add `POST /api/auth/register` through a route, controller, service, and validator.
- [x] Normalize email, require a 12-128 character password, hash it, and return safe user fields.
- [x] Return 400 for invalid input, 409 for duplicate email, and 429 when attempts/work limits are exceeded.
- [x] Require the configured origin and reuse the password-work limiter; never accept client ownership/role fields.
- [x] Give session-store operations explicit names such as `createSession`, separate from `createUser`.
- [x] Add offline registration tests plus a real database signup/login/isolation test.
- [x] Verify live database account creation, duplicate handling, and login from a registered account (confirmed by user).

**Acceptance:** A visitor can create an account without running a seed. Password hashes stay in the backend. Registration returns 201 and the frontend directs the user to sign in.

**Commands after REG01:**

```powershell
npm test --prefix backend
npm run check --prefix backend
# With db-test running as in OWN01:
npm run test:db --prefix backend
npm run dev --prefix backend
```

Files: `routes/auth.routes.ts` (URLs), `controllers/auth.controller.ts` (HTTP), `services/auth.service.ts` (registration/login flow), `services/users.service.ts` (Prisma user creation), `validators/auth.validation.ts` (field rules). An optional `auth:seed` account remains useful for development. After review, stage this task and commit with `git commit -m "REG01: add public account registration"`; push manually with `git push`.

### UIREG01: Signup screen [x]

- [x] Add `/register` with email, password, confirmation, submitting state, and field errors.
- [x] Link signup/login, show account-created feedback, and direct successful signup to login.
- [x] Build the frontend successfully.
- [x] Complete browser verification (confirmed by user).

**Commands after UIREG01:**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
```

**Your browser test:** Open http://127.0.0.1:5173/register. Try a short password, mismatched passwords, and a valid account. Repeat its email to see the duplicate message. Log in and create a manual lead. In a private window, register a second account: it must not see or edit the first account's lead. The same contact email may be saved independently. Check refresh/logout for both accounts. After review, stage this task and commit with `git commit -m "UIREG01: add signup screen"`; push manually with `git push`.

### D06: List leads [x]

- [x] Add `GET /api/leads` with a small bounded `limit` and pagination cursor/offset.
- [x] Return stable IDs and only intended public fields.
- [x] Add tests for empty, populated, and excessive-limit requests.

**Acceptance:** Results are paginated and the maximum page size is enforced.

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after D06 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "D06: implement lead pagination"`. Push with `git push` after review and successful checks.

### UI04: Lead list [x]

- [x] Build `/leads` with a compact table using the list route and pagination.
- [x] Show loading, empty, and failed-request states without fake records.

**Acceptance / Your browser test:** Sign in and open Leads. Confirm your own saved records and page limits; a newly registered account should show an empty state. Unowned seed records are not shared between users.

- [x] Complete browser verification (confirmed by user).

**Commands after UI04 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
# Open http://127.0.0.1:5173/leads
# Perform the browser test above after database setup and manager seeding.
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "UI04: implement lead list screen"`. Push with `git push` after review and successful checks.

### D07: Read one lead [x]

- [x] Add `GET /api/leads/:leadId`.
- [x] Return 404 for an unknown ID.
- [x] Add tests for a known and unknown ID.

**Acceptance:** The route returns exactly one lead or 404.

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after D07 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "D07: implement lead detail route"`. Push with `git push` after review and successful checks.

### UI05: Lead details [x]

- [x] Link each lead row to `/leads/:leadId`.
- [x] Show company, provider, known contact fields, and source evidence. Mark absent values as unknown and handle 404.

**Acceptance / Your browser test:** Open a lead and compare it with the list. Open an unknown ID and confirm a useful missing-lead message.

- [x] Complete browser verification (confirmed by user).

**Commands after UI05 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
# Open http://127.0.0.1:5173/leads
# Perform the browser test above after database setup and manager seeding.
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "UI05: implement lead detail screen"`. Push with `git push` after review and successful checks.

### D08: Create one lead [x]

- [x] Add `POST /api/leads` for manual demo entry.
- [x] Validate the body and handle duplicate email/source key.
- [x] Add tests for valid, invalid, and duplicate requests.

**Acceptance:** Valid input persists; invalid input returns 400.

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after D08 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "D08: implement manual lead creation"`. Push with `git push` after review and successful checks.

### UI06: Create lead form [x]

- [x] Add a New lead form using the create route.
- [x] Show field errors and duplicate handling; return to the saved record on success.

**Acceptance / Your browser test:** Create a synthetic lead, try an invalid email, then repeat the same email. Confirm only one valid record is stored.

- [x] Complete browser verification (confirmed by user).

**Commands after UI06 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
# Open http://127.0.0.1:5173/leads
# Perform the browser test above after database setup and manager seeding.
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "UI06: implement new lead form"`. Push with `git push` after review and successful checks.

### D09: Edit one lead [x]

- [x] Add `PATCH /api/leads/:leadId` for approved editable fields.
- [x] Validate changes and update `updated_at`.
- [x] Add tests for saved changes, invalid input, and an unknown ID.

**Acceptance:** Allowed edits persist and other fields cannot be changed.

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after D09 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "D09: implement validated lead editing"`. Push with `git push` after review and successful checks.

### UI07: Edit lead form [x]

- [x] Add edit controls for allowed fields using the patch route.
- [x] Preserve unsaved input when validation fails and refresh the saved record.

**Acceptance / Your browser test:** Edit a job title and refresh: it persists. Submit invalid input: show the error without losing the form.

- [x] Complete browser verification (confirmed by user).

**Commands after UI07 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
# Open http://127.0.0.1:5173/leads
# Perform the browser test above after database setup and manager seeding.
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "UI07: implement lead editing form"`. Push with `git push` after review and successful checks.

### D10: Record a CRM activity [x]

- [x] Migrate an `activities` table with lead ID, type, details, time, and idempotency key.
- [x] Add one write function for later agents and routes.
- [x] Add tests for repeating the same action.

**Acceptance:** A retry creates one activity row.

**Phase check (scripts added by D03-D05 and AU02):**

```powershell
docker compose up -d db  # planned in DB01
docker compose ps
npm run db:check --prefix backend       # planned in D03
npm run db:migrate --prefix backend     # planned in D04
npm run db:seed --prefix backend        # planned in D05
npm run auth:seed --prefix backend      # planned in AU02
npm run test:db --prefix backend        # planned in DB02
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
# Manually: login -> /api/auth/me -> list a lead -> logout -> /api/auth/me returns 401
# When finished: docker compose stop db (keeps the data volume)
```

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after D10 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose up -d --wait db
npm run db:migrate --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "D10: implement idempotent CRM activity storage"`. Push with `git push` after review and successful checks.

## Phase 3: Business profile, LangChain, and ICP

**Goal:** Turn a manager's business description into a validated ICP.

### I01: Validate business profiles [x]

- [x] Define description, target industries, regions, company size, and notes.
- [x] Reject empty/invalid fields with field-specific errors.
- [x] Test valid and incomplete examples.

**Acceptance:** Invalid profiles cannot enter the database.

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after I01 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "I01: implement business profile validation"`. Push with `git push` after review and successful checks.

### I02: Save and read profiles [x]

- [x] Migrate `business_profiles` with owner ID and timestamps.
- [x] Add `POST /api/business-profiles`, paginated `GET /api/business-profiles`, and `GET /api/business-profiles/:profileId`.
- [x] Add tests for owner access, validation, and unknown ID.

**Acceptance:** A signed-in manager can revisit a saved profile.

- [x] Verify against live PostgreSQL where applicable (covered by the passing automated checks; confirmed by user).

**Commands after I02 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose up -d --wait db
npm run db:migrate --prefix backend
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "I02: implement owned business profile storage"`. Push with `git push` after review and successful checks.

### UI08: Business profile form [x]

**Profile navigation fix:** The Business profiles navigation now opens `/business-profiles`, listing only the signed-in user's saved profiles. New profile opens a blank creation form; saving redirects to the saved profile URL.

- [x] Build profile creation and saved profile views using the profile routes.
- [x] Add a paginated saved-profile list and links back to saved records; keep New profile as a separate action.
- [x] Verify stored fields, repeated reads, profile listing, and owner isolation against the live database using read-only checks.
- [x] Show field validation and save/error states.

**Acceptance / Your browser test:** Submit an empty profile, then save a valid synthetic business. Refresh the saved profile URL and confirm the description and targets. Navigate to Leads, then Business profiles, and reopen the saved entry. New profile should open a separate empty form.

- [x] Complete browser verification (confirmed by user).

**Commands after UI08 (repository root):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
# Open http://127.0.0.1:5173/business-profiles/new
# Perform the browser test above after database setup and manager seeding.
```

**Commit checkpoint:** Review `git diff`, stage this task's files, and run `git commit -m "UI08: implement business profile screens"`. Push with `git push` after review and successful checks.

### BP01: Edit and delete owned business profiles [x]

- [x] Add owner-filtered PATCH and DELETE routes through separate controllers and services.
- [x] Validate full edit input and reject cross-user edits/deletes with 404.
- [x] Retain ICP versions after edits, clear the selected ICP, and cascade ICP deletion with profile deletion.
- [x] Add a prefilled edit screen and confirmed delete controls on the list and detail pages; support empty 204 responses.
- [x] Pass live HTTP checks using temporary transaction data that was fully rolled back; backend type check and frontend build pass.
- [x] User browser verification.

**Commands after BP01:**

```powershell
npm run dev --prefix backend  # terminal 1
npm run dev --prefix frontend # terminal 2
# Optional database regression rerun, with db-test running:
npm run test:db --prefix backend
```

**Your browser test:** Open http://127.0.0.1:5173/business-profiles. Edit a disposable profile, save it, and refresh to verify the changes. Existing ICP versions should remain but none should stay selected after an edit. Cancel one delete confirmation to keep the record, then delete the disposable profile and confirm it disappears. Deletion also removes its ICP versions. No migration is needed. After review, stage the task and run `git commit -m "BP01: add business profile editing and deletion"`, then push manually with `git push`.

### I03: LangChain model adapter [ ]

- [x] Install `@langchain/core` and `@langchain/groq`; add a Groq adapter using `GROQ_API_KEY` and `GROQ_MODEL`.
- [x] Create one model-calling function behind an interface.
- [x] Inject a fake model for tests; do not call a paid API during tests.
- [x] Set a 20-second outer timeout, 18-second provider timeout, 2,000 output-token limit, 16,000-character response limit, and zero automatic provider retries.
- [x] Verify a real call with the user's Groq account and available model (confirmed by user).
- [ ] Record the account-specific provider limits.

**Acceptance:** A fixed fake response can be returned without provider credentials.

**Commands after I03 (repository root):**

```powershell
npm test --prefix backend
npm run check --prefix backend
# For live verification later: set GROQ_API_KEY and GROQ_MODEL in backend/.env.
# Select a JSON-capable model available to your account; never commit the key.
npm run dev --prefix backend
```

Account limits vary by model and account; check [Groq limits](https://console.groq.com/docs/rate-limits) and [available models](https://console.groq.com/docs/models). Missing configuration returns a clear 503 when generation is requested; other application features remain usable. The [LangChain adapter reference](https://reference.langchain.com/javascript/langchain-groq) describes the installed integration. LangGraph is also installed but no workflow has been implemented.

### I04: ICP prompt [x]

- [x] Build a prompt from a validated profile.
- [x] Ask for target industries, regions, size, job roles, rationale, and unknowns.
- [x] Instruct the model to use supplied facts and mark uncertainty; treat embedded profile instructions as untrusted data.
- [x] Test that the prompt contains profile facts and no extra configuration fields or secrets.
- [x] User review of the prompt and automated check results.

**Acceptance:** The prompt does not invent company facts before the model is called.

**Commands after I04:**

```powershell
npm test --prefix backend
Get-Content backend/src/services/ai/icp.ts
```

### I05: Structured ICP output [x]

- [x] Define and validate the model's JSON output schema.
- [x] Reject malformed output, extra fields, unsupported industries/regions, and changed company-size targets; require explicit unknowns.
- [x] Return prompt/model versions with each validated result, ready for I06 persistence.
- [x] User review of valid/invalid model-output checks. Database persistence belongs to I06.

**Acceptance:** Bad model output cannot enter CRM state.

**Commands after I05:**

```powershell
npm test --prefix backend
npm run check --prefix backend
npm run build --prefix frontend
```

Review `backend/test/icp.test.ts`. Structural and target checks do not prove that free-text rationale is factually correct; generated rationale and suggested roles still require human review. **User confirmed real ICP generation, selection, and refresh.**

**Commit checkpoints:** Review/stage this task's files, then use `git commit -m "I03: add bounded LangChain Groq adapter"`, `git commit -m "I04: add grounded ICP prompt"`, and `git commit -m "I05: validate structured ICP output"` for the respective changes. Push manually with `git push` after successful checks and review. The agent cannot currently write `.git/index.lock`.

### I06: Generate and manage ICP versions [x]

**User verified normal generation, persistence, selection, and refresh.** Dedicated version-order, ownership, missing-model, malformed-output, provider-failure, and concurrent-request checks also passed against PostgreSQL with all synthetic data rolled back and no Groq calls.

- [x] Migrate `icps` linked to a profile.
- [x] Add `POST /api/business-profiles/:profileId/icps` using I03-I05.
- [x] Add `GET /api/business-profiles/:profileId/icps` and a selection action.
- [x] Define the selection route as `PATCH /api/business-profiles/:profileId/selected-icp` with an `icpId`; verify that the ICP belongs to that profile.
- [x] Test version order, selected version, model failure, ownership, and overlapping requests.

**Acceptance:** Downstream matching uses the selected validated version.

**Commands after I06:**

```powershell
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
```

The ICP checks live in `backend/test/database/icp.test.ts` and the shared `backend/test/helpers/icp-checks.ts`. After review, stage this task and commit with `git commit -m "I06: verify ICP version selection and failure handling"`; push manually with `git push`.

### UI09: ICP generation and selection [ ]

**Where to find the control:** Business profiles ? Open profile & ICP ? Generate ICP. The ICP panel is placed above the saved description so long profile text does not hide it. Frontend build passes; user confirmed generation, selection, and persistence after refresh.

**User verified generation, selection, and refresh. Error-state browser verification remains pending.**

- [x] Add Generate ICP, generation status, version history, and selection controls.
- [x] Display rationale, unknowns, and model errors through the frontend.
- [x] User verified successful generation, version selection, and refresh persistence.
- [ ] Verify a configured model failure in the browser.

**Acceptance / Your browser test:** Generate an ICP from the saved profile, inspect its evidence/unknowns, select a version, and refresh to confirm selection. Check a configured model failure shows an error.


**Phase check:**

```powershell
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
# Manually: login -> create profile -> generate ICP with configured model -> read/select ICP
```

## Phase 4: Lead discovery and qualification

**Goal:** Show candidate leads with explainable fit scores and uncertainty.

**Order:** EX01 -> EX02 -> EX03 -> EX04 -> L01 onward. Fetch through Hunter and evaluate the saved API results against the ICP.

**External tools:** Use Hunter as the primary provider for company discovery, business contact lookup, and email verification. Confirm available filters, API permissions, and free credits with the actual account before implementation. Tavily remains optional for additional web research. Provider records require review before saving to the CRM, with absent fields preserved as unknown.

### EX01: External company search service [x]

- [x] Add a Hunter Discover adapter using a server-side key in a request header; never put the key in query URLs or stored evidence.
- [x] Implement validated query/industry/country/headcount criteria, a 1-25 result limit, response-size and timeout bounds, request limits, and zero automatic retries.
- [x] Map domain-based provider identity, company names, safe evidence, applied filters, and retrieval times. Unknown attributes remain null.
- [x] Store owner-scoped search snapshots in `company_searches`, separately from reviewed CRM records; deduplicate suggestions by domain.
- [x] Apply the evidence migration; pass 47 regular tests and rollback-based PostgreSQL evidence checks with fixed provider responses.
- [x] Verify actual Hunter account access and one real search with a configured key (user confirmed successful request and saved evidence).

**Acceptance:** A real API request returns traceable company suggestions. Missing credentials, rate limits, and provider errors produce clear results.

**Your setup:** Add `HUNTER_API_KEY` to `backend/.env`. Set `HUNTER_CHECK_PROFILE_ID` to the UUID from a saved business profile's URL, then select an ICP on that profile. Do not paste the key in chat or commit `.env`.

```env
HUNTER_API_KEY=your_actual_hunter_key
HUNTER_CHECK_PROFILE_ID=your_saved_profile_uuid
```

**Commands after EX01 (repository root):**

```powershell
npm test --prefix backend
npm run db:migrate --prefix backend
npm run hunter:check --prefix backend
```

`hunter:check` makes one real Discover request from the selected ICP with limit 1 and saves the result as owner-scoped evidence. It does not import CRM contacts/companies. An empty result is valid. The command reports missing configuration, rejected credentials, unavailable Discover access, provider limits, and failures safely. The development migration has already been applied in this workspace; `db:migrate` is safe to rerun.

Files: `integrations/hunter-discover.ts` (provider request/mapping), `validators/company-search.validation.ts` (input rules), `services/company-search.service.ts` (owned evidence storage), and `hunter-check.ts` (manual live check). The [Hunter API reference](https://hunter.io/api-documentation#discover) defines the endpoint and supported filters. Account permissions and limits require confirmation with the actual account. Natural-language criteria use Hunter's documented query support; returned filters are retained rather than assuming every target was applied.

**Optional isolated regression:** Start `db-test`, run `npm run test:db --prefix backend`, then stop it. Discovery tests use fake provider responses. After successful live verification/review, stage this task and commit with `git commit -m "EX01: add Hunter company discovery and evidence storage"`; push manually with `git push`.

### EX02: Company research route and screen [ ]

- [x] Add authenticated POST/GET company-search routes; derive criteria from an owned profile's selected validated ICP and accept a 1-3 result limit.
- [x] Add a company search panel with source links, applied filters, loading, empty, and provider error states.
- [x] Add reviewed saving into owner-scoped `prospects`, unique by user/domain. Do not create email/contact records during this action.
- [x] Add `/companies` and paginated `GET /api/prospects` for reviewed companies; repeated saves return the existing record.
- [x] Label live, cached, and saved results with retrieval time and snapshot expiry.
- [x] Reuse positive company searches for 24 hours and empty results for 1 hour; cache keys include canonical criteria, owner, profile, and selected ICP. Reuse larger cached result sets for smaller requested limits.
- [x] Coalesce identical in-flight searches within one backend process; page loads and saved-result reloads never call Hunter.
- [x] Persist shared live-attempt limits and serialize quota reservations in PostgreSQL. Default limits: 20/month app-wide, 5/day app-wide, 3/day per user; UTC resets. Cached results remain usable when the allowance is exhausted.
- [x] Apply migration `20261201000300_company_review_cache_budget` and count existing live search snapshots in the app allowance.
- [x] Pass 50 regular tests, backend checks, frontend build, and rollback-based PostgreSQL HTTP checks with fake provider responses.
- [x] Run the updated isolated database suite, including the parallel quota-reservation test (user confirmed, then rerun successfully with EX04).
- [x] Confirm working credentials and live company search (user verified HTTP 200 and application search after adjusting local daily limits).
- [ ] Complete remaining browser review: cache reuse, reviewed company saving, duplicate prevention, and persistence.

**Acceptance / Your browser test:** Search for companies matching an ICP, inspect source links, save one reviewed suggestion, and confirm repeated saves do not duplicate it. Complete EX01 and EX02 before L01.

**Commands after EX02 (repository root):**

```powershell
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix frontend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
# In separate terminals:
npm run dev --prefix backend
npm run dev --prefix frontend
```

**Your browser test:** Open a saved business profile and select its ICP. Under **Find companies for the selected ICP**, choose 1-3 companies. Clicking **Find companies** may make one real Hunter request if no fresh matching cache exists. Repeat the same request: it should say cached and leave the allowance unchanged. Inspect the domain/source, click **Save company**, open **Saved companies**, and refresh. The company should appear once. Opening/reloading either page only reads our database. **Refresh from Hunter** explicitly asks for a new live request and requires confirmation; use it only if you intend to consume another attempt.

The app allowance is not Hunter's actual remaining balance. Other Hunter clients/web activity are outside this counter. Failed/reserved attempts count conservatively, and prior manual live snapshots are counted during migration. Search data and reviewed companies stay private to each user. Contacts and email verification still belong to EX03/EX04. This task implements company-result caching only; the proposed contact/verification caches are not implemented yet.

Files: `routes/company-search.routes.ts` (URLs), `controllers/company-search.controller.ts` (HTTP), `services/company-search.service.ts` (cache and reviewed saving), `services/discovery-budget.service.ts` (persistent reservations), `validators/company-search-request.validation.ts` (request rules), `frontend/src/Companies.tsx` (search/saved-company screens), and `frontend/src/api/client.ts` (shared HTTP client).

After checks and review, stage this task and run `git commit -m "EX02: add company research review caching and search budgets"`, then push manually with `git push`. Live Hunter requests were not made during agent testing; fake transport and transaction rollback checks were used.

**Credential diagnostics:** Run `npm run hunter:account --prefix backend` to check the current local key against the account-information endpoint. This does not perform company discovery or alter app search counters. Only HTTP status and safe balance fields are printed. Restart the backend after changing `.env`. User verified HTTP 200 and working application search. Local daily limits were raised to 6 app-wide and 6 per user after earlier failed attempts; default limits and the monthly cap remain unchanged.

### EX03: Business contact lookup [ ]

- [x] EX03a: Implement `findBusinessContacts(domain, limit)` adapter using Hunter Domain Search, header authentication, fixed endpoint, normalized domain, and a 1-3 contact cap.
- [x] EX03a: Reuse the existing Hunter mapper for sources, confidence, missing values, and historical verification; deduplicate returned emails and report rejected contact counts.
- [x] EX03a: Bound response size, timeout, concurrency, per-second/minute requests, and sanitize provider errors with no automatic retries. Eight new mocked tests pass; all 61 regular tests pass.
- [ ] EX03a: Commit the completed adapter mini task (deferred until the user requests Git work).
- [x] EX03b: Add owner-scoped contact-search snapshots, cache expiry, and persistent contact-lookup attempt limits; retain empty results briefly and coalesce duplicate requests.
- [x] EX03b: Add protected routes/controllers/services for a saved company's contacts. Check company/snapshot ownership and derive the domain from the saved company.
- [x] EX03c: Import selected valid contacts from an owned saved snapshot into the user's leads without overwriting existing records or creating duplicates.
- [x] Show contacts on the company detail screen and allow selected records to be reviewed before import.
- [x] Display empty results, missing fields, and exhausted credits clearly. Cache lookups and limit requests per run.
- [x] Apply `20261201000400_contact_lookup`, regenerate Prisma Client, compile backend, pass all 63 regular tests, and build frontend.
- [x] Run mocked HTTP/database checks for ownership, caches, quota reservations, imports, and duplicate prevention (user confirmed EX03 suite, then all 18 database tests passed with EX04).
- [ ] User browser review: look up a saved company, inspect sources, import a selected contact, repeat without duplicates, and confirm persistence. Leave pending until the user confirms.

**EX03a files:** `backend/src/integrations/hunter-contacts.ts` makes and validates the provider request, reusing `hunter-mapping.ts`; `backend/test/hunter-contacts.test.ts` uses fake HTTP responses. No installation or migration is needed for the adapter alone.

**Commands after EX03a (repository root; both passed):**

```powershell
node backend/node_modules/typescript/bin/tsc -p backend/tsconfig.json
node --test backend/dist/test/*.test.js
```

The adapter follows the [official Hunter Domain Search reference](https://hunter.io/api-documentation). An email's historical Domain Search verification is provider evidence; EX04 will implement an explicit new verification request.

**EX03b / EX03c files:** `services/contact-search.service.ts` handles owned company detail, snapshots, caches, reviewed imports, and existing-lead preservation. `services/hunter-budget.service.ts` reserves attempts using a PostgreSQL advisory lock. `validators/contact-search.validation.ts` validates requests and rejects caller-supplied domains/owners. `controllers/contact-search.controller.ts` and `routes/contact-search.routes.ts` handle HTTP. `frontend/src/Contacts.tsx` shows company details, contact evidence, and import actions. `test/helpers/contact-research-checks.ts` and `test/database/hunter-budget.test.ts` add mocked HTTP/database and concurrent-reservation checks; their execution remains pending.

**Routes:** `GET /api/prospects/:prospectId`, `GET/POST /api/prospects/:prospectId/contacts`, `GET /api/contact-searches/budget`, and `POST /api/contact-searches/:searchId/leads`. Imports use a saved owned snapshot, not caller-supplied contact data. Positive caches last 24 hours, empty caches one hour; page loads only read saved data.

**Contact allowance defaults:** `HUNTER_CONTACT_MONTHLY_LIMIT=10`, `HUNTER_CONTACT_DAILY_LIMIT=3`, `HUNTER_CONTACT_USER_DAILY_LIMIT=2`. UTC app counters include failed/reserved attempts and are separate from company discovery. Hunter's credits may be shared across tools; these app counters do not represent that balance. `.env` overrides are optional.

**Commands after EX03b / EX03c (repository root):**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix frontend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
```

Generation, development migration, backend compilation, all 63 EX03 regular tests, and frontend build passed. The user started the isolated database and confirmed its suite passed. The agent reran the complete suite after EX04: all 18 database tests passed, including company/contact ownership, caching, reviewed imports, and concurrent allowance reservations. **The database blocker is resolved.** No live Hunter calls were made. Git is deferred at the user's request.

**Your EX03 browser review (leave pending):** Restart backend/frontend using their existing `npm run dev --prefix ...` commands. Open **Saved companies -> Review contacts**; loading the page must not request Hunter. When ready to spend credits, explicitly choose 1-3 contacts and click **Find contacts**. Inspect names, roles, confidence, historical verification and source links. Import a reviewed contact and open its lead. Repeating the lookup should reuse the cache without increasing the counter; repeating an import must preserve the existing lead. Refresh company and lead pages to verify persistence. Empty/error cases can use mocks without extra live calls. Stop the test database with `docker compose stop db-test` after checks when it is no longer needed.

**Acceptance / Your browser test:** Look up one company domain, inspect returned contact evidence, and import a selected valid record without creating duplicates.

### EX04: Email verification [ ]

- [x] EX04a: Implement `verifyBusinessEmail(email)` using Hunter Email Verifier, fixed endpoint, header authentication, bounded input/body/time, request limits, and zero retries.
- [x] EX04a: Preserve provider statuses (including uncertain/catch-all and unfamiliar values), deliverability score, nullable SMTP checks, and actual provider verification date. Handle HTTP 202 as pending and HTTP 222 as an inconclusive failure without inventing a result. Eight mocked adapter/validation tests pass.
- [x] EX04b: Add `EmailVerification` owner/lead/email-scoped snapshots and apply migration `20261201000500_email_verification`; regenerate Prisma Client.
- [x] EX04b: Add separate route/controller/service layers for saved verification, explicit verification/refresh, and app allowance. Derive the email from the owned lead and reject caller-supplied email, owner, score, or status.
- [x] EX04b: Reuse the latest current-email snapshot for 7 days for recognized completed categories, 1 hour for uncertain/unfamiliar statuses, and 1 minute for pending. Never fall back to an older valid snapshot after a newer uncertain snapshot expires.
- [x] EX04b: Reserve persistent verification attempts separately from company/contact counters. Coalesce identical in-flight requests within a backend process. Cached/saved reads need no key or allowance; failed live requests still count.
- [x] EX04b: Prevent a delayed response from applying after the lead changes, including email changed away and back. Keep provider errors/pending responses from replacing the last completed lead status. Preserve contact confidence and discovery source evidence.
- [x] EX04c: Show saved/live/cached verification, score, SMTP evidence, request time, actual provider date, expiry, loading/error/allowance states on lead details. Opening the screen performs no live call. Pending has no automatic polling.
- [x] EX04c: Make uncertainty and catch-all limits clear; verification does not approve or send outreach. Preserve prior displayed results on provider failures.
- [x] Compile backend, pass all 71 regular tests and all 18 isolated database tests, and build frontend. Provider calls use mocks exclusively.
- [ ] User browser/live review below: verify a permitted demo address and inspect persistence/cache behavior. Leave pending until the user confirms.

**Commands after EX04a (repository root):**

```powershell
npm test --prefix backend
```

**Commands after EX04b (repository root):**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run check --prefix backend
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
```

The development migration and generated client are already updated in this workspace. The database runner applied the test migration and reran deployment to verify no pending migrations. The backend compiler, regular tests, database suite, and frontend build passed; no additional installation or API key is needed for this feature beyond the existing Hunter configuration.

**Commands after EX04c / start browser review:**

```powershell
npm run build --prefix frontend
# Backend terminal (restart an existing dev process with Ctrl+C first):
npm run dev --prefix backend
# Separate frontend terminal:
npm run dev --prefix frontend
```

**Files and purposes:** `integrations/hunter-verification.ts` calls Hunter and maps safe evidence; `validators/email-verification.validation.ts` restricts request fields; `services/email-verification.service.ts` enforces ownership, caches, saved snapshots and edit-race checks; `controllers/email-verification.controller.ts` handles HTTP; `routes/email-verification.routes.ts` registers URLs. The shared `services/hunter-budget.service.ts` reserves verification attempts. `frontend/src/Verification.tsx` renders the lead verification panel; `frontend/src/components/HunterAllowance.tsx` shares allowance display with contacts. Tests are `test/hunter-verification.test.ts`, `test/helpers/email-verification-checks.ts`, and `test/database/email-verification.test.ts`.

**Routes:** `GET/POST /api/leads/:leadId/verification` and `GET /api/email-verifications/budget`. POST accepts only optional boolean `refresh`; the backend loads the email from the owned lead. HTTP 202 responses remain pending for manual checking after a minute; a refresh during that minute reuses the pending snapshot. Each actual outbound check/poll counts toward the app's attempt budget even where Hunter may bill repeated pending checks only once. No automatic polling or retries are performed.

**Verification allowance defaults:** `HUNTER_VERIFICATION_MONTHLY_LIMIT=10`, `HUNTER_VERIFICATION_DAILY_LIMIT=3`, `HUNTER_VERIFICATION_USER_DAILY_LIMIT=2`; overrides in `.env` are optional. App counters reset at UTC calendar boundaries. These are not Hunter's remaining credits; account credits may be shared with contact lookup. The deliverability score is separate from a contact's Hunter discovery confidence. Request time and actual provider verification date are displayed separately; absent provider dates stay unknown. The adapter follows the [official Hunter Email Verifier reference](https://hunter.io/api-documentation).

**Your browser review (EX02 -> EX04 checkpoint; leave pending):**

1. Open an existing business profile and selected ICP. Reuse an already saved/cached company search where possible; inspect its source and save a reviewed company. Confirm it appears once after refresh.
2. Open **Saved companies -> Review contacts**. Opening/reloading the page must not call Hunter. When ready to spend credits, run one lookup of 1-3 contacts, inspect sources/confidence, and import one reviewed contact.
3. Open the imported lead. Click **Verify email** only when ready for a live request, confirm the prompt, and inspect the status, score, request time, and provider verification date (which may be earlier or absent). If pending, wait a minute and manually check again; no repeated live checks are needed for error testing.
4. Repeat **Verify email** without forcing refresh: a fresh snapshot should say cached and leave the counter unchanged. Reload the lead: it should show the saved result without a Hunter call.
5. Repeat the contact import or reopen the company: the existing lead should remain, with no duplicate. Check that uncertain/catch-all statuses are not shown as outreach approval. Automated mocks already cover errors, empty results, ownership, quota exhaustion, and edited-email races.

**Browser review deferred by the user; sequential implementation resumed beyond EX04.** Git remains deferred. Stop the isolated test container when no longer needed with `docker compose stop db-test`.

**Acceptance / Your browser test:** Verify a permitted demo address and confirm the provider status appears with its check time.

### L01: Match leads to ICP [x]

Uses saved, owner-scoped CRM leads. No provider requests or evaluation CSV imports are made during matching. Manual and synthetic origins remain visibly labeled.

- [x] Compare only fields actually stored on a user's lead/company and the validated owned ICP; never fill gaps from search criteria or ICP targets.
- [x] Return matched, uncertain, and excluded IDs with field reasons and evidence sources.
- [x] Test missing industry, mismatched region, numeric size ranges, and owner-scoped fact selection; 75 regular tests pass.

**Acceptance:** A lead with unknown data is not treated as a confirmed match.

### L02: Candidate route [x]

- [x] Add protected `GET /api/icps/:icpId/candidates` with bounded limit/offset; load ICP/profile and leads under the authenticated owner.
- [x] Return lead IDs, evidence, score factors, and exclusion reasons. Scope summary counts to the returned page.
- [x] Pass isolated database checks for foreign/missing ICPs, pagination, private leads, different ICP versions, and unknown/excluded records.

**Acceptance:** Manager can inspect why a lead was suggested.

### UI10: Candidate results [ ]

- [x] Show candidates for the selected ICP with match evidence, provisional scores, missing evidence, range ceiling, and bounded pagination. Frontend build passes.
- [x] Link each candidate to lead details with the ICP context; changing selected ICP remounts the comparison and resets pagination.
- [ ] User browser review: inspect candidates, their evidence, pagination, and changes after selecting another ICP.

**Acceptance / Your browser test:** Select an ICP, find candidates, and inspect matching reasons. Verify changing the ICP refreshes results.


### L03: Rule score and category [x]

Rule policy is `rules-v2`: industry 35, region 25, company size 20, role 20; High Fit >=75, Medium Fit >=40, otherwise Low Fit. Missing evidence and scores within five points of a boundary remain uncertain. A required industry/region mismatch excludes the lead regardless of its numeric category.

- [x] Define versioned score factors, weights, thresholds, and borderline margin separately from prompts.
- [x] Convert scores to High/Medium/Low Fit; mark missing evidence and borderline results and label provisional categories.
- [x] Test every factor, missing data, 39/40 and 74/75 boundaries, range containment/disjoint/partial overlap, and deterministic repeat results.

**Commands after each of L01, L02, UI10, and L03 (repository root):**

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix frontend
# Database checks for L02 (test database must be running):
npm run test:db --prefix backend
# Separate terminals for deferred browser review:
npm run dev --prefix backend
npm run dev --prefix frontend
```

No migration, dependency installation, or provider credential is needed for these read-only comparisons. Open a saved profile with a selected ICP and find **Compare saved leads with this ICP**. Inspect actual/target values, field sources, missing evidence, and exclusions. Only stored CRM fields are used; manual edits are labeled as CRM facts rather than attributed to Hunter. Industry/region/role match exactly after case/whitespace normalization (no aliases or geographic inference). Company size accepts numeric containment; partial overlap is unknown. No qualifications or outreach approvals are saved yet.

**Files:** `services/scoring.service.ts` (policy/matching), `services/candidates.service.ts` (owned ICP/lead queries and known field sources), `validators/candidates.validation.ts` (query limits), `controllers/candidates.controller.ts` / `routes/candidates.routes.ts` (HTTP), and `frontend/src/Candidates.tsx` / `Icp.tsx` (selected-ICP comparison screen). Tests: `scoring.test.ts`, `candidates.test.ts`, and `test/database/candidates.test.ts`.

**Acceptance:** The same inputs always give the same score and factors.

### L04: Optional LangChain explanation [x]

- [x] Give the configured LangChain/Groq text model only known scoring factors and required caution codes, with a bounded timeout/output and per-instance concurrency guard. Calls are explicit; qualification itself does not call a model.
- [x] Validate a closed JSON response of existing factor IDs and mandatory warning codes. Backend code renders all factor text; reject free prose, invented fields/facts, numeric overrides, missing cautions, and unknown references.
- [x] Keep the rule score authoritative and return rule evidence unchanged if the model is absent, fails, or returns invalid data. Mocked regular and HTTP/database checks pass.

**Commands after L04:**

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
```

Files: `services/ai/matching-explanation.ts` (grounded prompt/parser/fallback), `services/matching-explanation.service.ts` (owned context and concurrency), separate matching-explanation controller/router, and `qualifications.test.ts` (mocked checks). `POST /api/leads/:leadId/match-explanation` accepts only an owned `icpId`. No names, emails, keys, or unrelated profile text are supplied to the model. The model prioritizes existing evidence; it cannot write free-form claims or alter the score.

**Acceptance:** Model failure cannot silently change the numeric score.

### L05: Save qualification and review item [x]

- [x] Apply `20261201000600_qualifications_reviews` and regenerate Prisma Client; add immutable qualification snapshots and review items.
- [x] Add owned `POST /api/leads/:leadId/qualifications` with ICP ID and paginated GET history with the user's current selected ICP choices.
- [x] Save score, category, factors, evidence sources, rule version, match/uncertainty status, and fingerprint of the exact inputs. `sourceRunId` remains null until workflow integration; callers cannot inject it.
- [x] Deduplicate retries/concurrent requests for identical inputs. Lock current profile/lead/company versions while persisting and create a pending review only for non-excluded uncertain/borderline results.
- [x] Test retries, ownership, automatic exclusions, known-fit cases, stale lead/company/profile inputs, and review gates. All 80 regular and 20 isolated database tests pass; frontend build passes.

**Commands after L05:**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
```

Files: `services/lead-evaluation.service.ts` (owned inputs and fingerprint), `services/qualifications.service.ts` (snapshots, retry handling, freshness/fit gate), separate qualification controller/router, and `test/database/qualifications.test.ts`. Editing a lead/company/profile invalidates an earlier qualification and its approval for the current inputs. An excluded lead cannot be made eligible by its numeric score. These are fit gates only; no outreach sending or workflow execution is implemented here.

**Acceptance:** Borderline leads cannot proceed to outreach until reviewed.

### UI11: Qualification results [ ]

- [x] Add a business-profile/selected-ICP choice and qualification action on lead details, with saved scores, categories, factor evidence, freshness and fit gate.
- [x] Keep pending/stale/blocked labels visible; link the review queue and expose the optional explicit AI prioritization action. Frontend build passes.
- [ ] User browser review below.

**Commands after UI11 (separate terminals):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend
npm run dev --prefix frontend
```

Files: `frontend/src/Qualifications.tsx`, `Crm.tsx`, and `Candidates.tsx`. Opening lead details only loads saved data; **Qualify lead** is deterministic. **Prioritize evidence with AI** confirms before making a model request and is optional.

**Acceptance / Your browser test:** Qualify synthetic high, low, and uncertain examples. Inspect the factors and confirm uncertain leads remain blocked.


### L06: Review uncertain leads [x]

- [x] Add owned, bounded `GET /api/review-items` (pending/approved/rejected/all) and `PATCH /api/review-items/:reviewId` for approve/reject with a required reason.
- [x] Store reviewer, decision time, and qualification reference. Reject invalid, foreign, stale-approval and conflicting decisions; identical retries retain the original decision timestamp.
- [x] Test rejection/pending gates, explicit approval, stale-input invalidation, and exactly-once decision persistence under retries. A decision clears only the fit gate; once-only workflow/outreach side effects belong to their later tasks and are not claimed here.

**Commands after L06:**

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
```

Files: separate `routes/reviews.routes.ts`, `controllers/reviews.controller.ts`, and `services/reviews.service.ts`; review and qualification body validators are in `validators/qualifications.validation.ts`. Decisions are scoped to the same owner as the qualification, lead and ICP.

**Acceptance:** A manager can resolve an uncertain lead through the API with a traceable decision.

### UI12: Lead review queue [ ]

- [x] Build protected `/reviews` using the review-item list/decision routes, status filtering and bounded pagination.
- [x] Show saved evidence, approve/reject controls, required reason, and persisted decision state; disable approval for stale inputs. Frontend build passes.
- [ ] User browser review below.

**Commands after UI12 (separate terminals):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend
npm run dev --prefix frontend
```

**Deferred phase-4 browser review:** Open a saved profile's candidate panel and inspect real/unknown/mismatched factors. Open a lead, choose a selected ICP, qualify it twice, and confirm one unchanged snapshot/review item. Use **Fit review queue** to approve one uncertain item and reject another with reasons. Reload and check decisions persist. Edit a previously approved lead; its old qualification must become stale and blocked, and requalifying should create a new snapshot. A known required mismatch must stay blocked even at 75 points. Optional AI prioritization may use Groq; all automatic tests used fake models. No Hunter calls are needed for this review.

**Acceptance / Your browser test:** Approve one uncertain lead and reject another. Refresh and confirm decisions persist and duplicate clicks do not repeat actions.


**Phase check:**

```powershell
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
# Manually: selected ICP -> candidate route -> qualification -> inspect review item
```

## Phase 5: Knowledge retrieval (RAG)

**Goal:** Give outreach drafting source-backed product information.

### R01: Add authorized knowledge documents [x]

- [x] Add author-written fictional product facts and messaging guidelines in `backend/src/fixtures/knowledge-demo.ts`, explicitly labeled synthetic and used only in isolated tests/demos.
- [x] Keep dataset/contact lists and real secrets out of fixtures. Product-note input accepts no owner/profile overrides and rejects private-key headers and known credential assignments. No CSV import, URL fetching, or automatic ingestion is added.
- [x] Record source names, immutable versions, and source-location labels. Product facts remain scoped to the owning user and the specific business profile.

**Commands after R01:**

```powershell
npm run check --prefix backend
npm test --prefix backend
```

Fixture source locations point to the author-written fixture file. These demo capabilities are fictional and do not describe a user's real business; they are not automatically inserted into normal CRM/product knowledge.

**Acceptance:** Every fact used for drafting can be traced to a source.

### R02: Split and store chunks [x]

- [x] Make deterministic chunk IDs, exact text, document ID, source offsets, order, and chunk algorithm version; preserve Unicode boundaries.
- [x] Apply `20261201000700_knowledge_documents` and regenerate Prisma Client. Scope documents to user and business profile; cascade deletion to passages.
- [x] Test exact source slices, stable IDs, retry/concurrent ingestion, immutable versions, deletion, and isolation across users/products. All 84 regular and 21 isolated database tests pass; frontend build passes.

**R02 implementation:** `knowledgeDocumentInput` validates bounded plain-text product notes and metadata. `knowledgeChunks` creates deterministic IDs from document ID, position, exact UTF-16 source offsets, text, and chunk algorithm version. Passages are at most 1000 UTF-16 code units with about 150 overlap; Unicode surrogate pairs stay intact. `KnowledgeDocument`/`KnowledgeChunk` are migrated with owner/profile/document relations. Identical source-name/version/content retries reuse the existing document and passages; changing the same version returns 409 and requires a new version. Source locations are labels, not fetched URLs or filesystem reads.

**Commands after R02:**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
```

Files: `services/knowledge-documents.service.ts` (owned/versioned persistence), `services/knowledge-chunks.service.ts` (deterministic source passages), `validators/knowledge.validation.ts`, separate knowledge-document controller/router, and `test/knowledge.test.ts` / `test/database/knowledge.test.ts`. All regular/database tests and the frontend build pass.

**Acceptance:** Re-ingestion does not create duplicate chunks.

### UI13a: Product source entry and passage preview [ ]

- [x] Build protected `/knowledge`: choose a business profile, save source name/version/location and product text, list versions, inspect exact passages, and explicitly delete a version. Frontend build passes.
- [ ] User browser review: save a product note, resubmit the same version without duplicates, use a new version for changed text, inspect passages/source locations, and confirm each profile's sources remain separate after reload.

**Commands after UI13a (separate terminals):**

```powershell
npm run build --prefix frontend
npm run dev --prefix backend
npm run dev --prefix frontend
```

Files: `frontend/src/Knowledge.tsx`, `App.tsx`, and `components/CrmPage.tsx`. Open **Product knowledge** from the CRM navigation. Source saving, listing, passage viewing, and deletion do not call Hunter or a model. Semantic search was subsequently implemented in R03/R04/UI13; its user browser review remains pending below.

### R03: pgvector and embeddings [x]

- [x] Enable pgvector and apply `20261201000800_knowledge_embeddings` in development/test PostgreSQL; regenerate Prisma Client. Store 384-dimensional vectors with model key, model ID, revision, input hash, and cascade linkage to passages.
- [x] Install Transformers.js 3.8.1 (user completed installation; package/runtime import verified).
- [x] Download and cache quantized `Xenova/all-MiniLM-L6-v2`. User confirmed `ready: true`, 384 dimensions and q8 CPU loading; the agent verified a successful cached offline run afterward.
- [x] Add a lazy LangChain `Embeddings` adapter for the pinned quantized MiniLM revision, mean pooling, normalized 384-dimensional output, one-at-a-time CPU execution, and offline app operation. Query and document methods share the same pipeline.
- [x] Add `knowledge:ingest` and a separate read-only `knowledge:ingest:preview` command. Add protected per-document status/index routes and a **Prepare for search** action on product knowledge. Tests use a distinctly labeled fake embedding model, never store fake vectors under the real model key, and never download model files.
- [x] Test vector dimensions, finite/nonzero/normalized output, safe errors, cache integrity, atomic multi-batch writes, concurrent retries, model-version separation, ownership, and deletion during indexing. All 89 regular and 22 isolated database tests pass; frontend build passes.
- [x] Fix first-download timeout: allow 15 minutes, display percentages/elapsed time, and detect incorrect model size/SHA-256. The explicit preparation command removes only the known incomplete/corrupt model-cache artifact before retrying; runtime/offline checks never repair or download files.
- [x] Verify the complete model size/checksum and real local embedding output with `embeddings:prepare` (user) and `embeddings:check` (agent: `ready: true`, `offline: true`). The previous interrupted-download blocker is resolved. Browser review is tracked separately in UI13b below.

**Acceptance:** The same document can be ingested twice without duplicates.

**Setup status:** Dependency installation and real model preparation are verified. The user completed the revised download and the agent ran a successful offline embedding check from the cache. Preparation allows 15 minutes, shows progress and validates the pinned model's 22,972,370-byte size and SHA-256. Cache-only progress messages say loading/reading cached files (the library emits a download-named event even for local reads). Use `embeddings:check` for future cached checks; do not start multiple preparations against the same cache. R04 retrieval, R05 grounding, UI13 semantic search and LangGraph remain pending.

**Commands for R03 (repository root):**

```powershell
# First download or repair an interrupted model download (shows progress):
npm run embeddings:prepare --prefix backend
# After ready:true, verify cached operation without downloading or modifying files:
npm run embeddings:check --prefix backend
# The vector migration/client are already applied/generated in this workspace:
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
npm run build --prefix frontend
```

The model is `Xenova/all-MiniLM-L6-v2`, pinned to revision `751bff37182d3f1213fa05d7196b954e230abad9`, quantized `q8`, mean-pooled/normalized on CPU. Cache: `backend/.cache/embeddings/` (ignored by Git). Its weights are about 23 MB plus tokenizer/config files, not the full multi-variant repository. The [model card](https://huggingface.co/Xenova/all-MiniLM-L6-v2) documents 384-dimensional embeddings; the [weight pointer](https://huggingface.co/Xenova/all-MiniLM-L6-v2/raw/main/onnx/model_quantized.onnx) publishes size/checksum. Normal app requests use `local_files_only` and never download or send product text to Hugging Face. No Hunter/Groq keys are needed for local embeddings.

**Files:** `services/ai/embeddings.ts` (LangChain adapter, model metadata/key, output/cache validation), `embeddings-prepare.ts` (explicit download/repair/offline setup check), `services/knowledge-index.service.ts` (owned status, batch embedding and atomic/idempotent vector writes), separate `knowledge-index` controller/router, `knowledge-ingest.ts` (optional developer CLI), and `frontend/src/KnowledgeIndex.tsx` (preparation status/action). Tests: `test/embeddings.test.ts` and `test/database/knowledge-index.test.ts`.

**Routes:** `GET/POST /api/knowledge-documents/:documentId/index`. GET only reads status; POST accepts no fields and derives the saved passages/model from server state. Ownership is checked before invoking embeddings. All vectors are validated before writes; deletion during computation produces a safe 404, not orphan vectors. Model/config revisions get separate keys, and identical input hashes reuse their vectors.

**Normal browser workflow:** restart backend/frontend, open **Product knowledge**, choose the owning business profile, save/open a source, then click **Prepare for search**. This explicit action runs locally and reports prepared passage counts; semantic search itself is still R04/UI13. Existing source saving/viewing and status reads do not invoke embeddings.

**Optional developer CLI:** set `KNOWLEDGE_OWNER_EMAIL` and `KNOWLEDGE_DOCUMENT_ID` in `backend/.env` for one existing owned source. `npm run knowledge:ingest:preview --prefix backend` is read-only and does not load model weights. `npm run knowledge:ingest --prefix backend` indexes that source and reports stored/reused counts. These settings are unnecessary for normal users using the authenticated screen. Fake embeddings are injected only in isolated tests, not exposed as an application fallback.

### UI13b: Prepare product passages for search [ ]

- [x] Show preparation status and an explicit **Prepare for search** action on an opened product source. Page loads only read status; already indexed passages are reused. Frontend build and mocked HTTP/database checks pass.
- [ ] User browser review: save/open a product source, prepare its passages, reload status, and confirm repeated preparation reuses vectors. Leave pending until the user confirms.

**Commands after UI13b (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open **Product knowledge**, choose a business profile, open a source, and click **Prepare for search**. This runs the cached model locally and displays the prepared passage count. It does not call Hunter or Groq. Actual semantic search is still R04/UI13.

### R04: Retrieval tool [x]

- [x] Implement validated `retrieveKnowledge` against pgvector cosine search using the same pinned model/configuration as indexing. Bound questions, result count and concurrent requests; coalesce identical in-flight requests.
- [x] Return exact passage text, chunk/document IDs, source name/version/location, source offsets, similarity and source-preparation warnings. Threshold 0.35 is a relevance policy, not an accuracy/confidence percentage.
- [x] Test relevant/unrelated/no-match results, no-source/unprepared states, ownership, model revisions, input hashes, explicit versions and coalescing. Fix the read-only test assertion to count only its own fixtures while other DB tests run concurrently. All 94 regular and 23 database tests pass; frontend build passes.
- [x] Scope every query to the acting owner/profile; select the newest saved version per source name by default. Do not substitute an older prepared version when the newest is unprepared. Explicit selections allow only owned versions from that profile and one version per source name.
- [x] Verify real cached MiniLM ranking offline with synthetic stock/account questions. Relevant similarities were 0.573/0.665; an unrelated astronomy question stayed below 0.35. This is a smoke check, not the dataset evaluation.

**Commands after R04:**

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
npm run build --prefix frontend
```

Files: `services/knowledge-retrieval.service.ts` (owned source/version selection, readiness, ranking), `validators/knowledge-search.validation.ts` (bounded input), separate knowledge-search controller/router, `test/knowledge-search.test.ts`, and `test/database/knowledge-retrieval.test.ts`. No migration or dependency install is needed for R04. GET/page loads do not search; the authenticated POST below uses the locally cached embedding model and makes no Hunter/Groq call.

**Acceptance:** A relevant chunk ranks above an unrelated chunk.

### R05: Grounding check [x]

- [x] Add a LangChain `PromptTemplate` grounding section for later outreach drafting with bounded source text, IDs, versions and locations. Treat source content as data, not instructions; retain only whitelisted source fields.
- [x] Validate structured product claims against the exact supplied excerpts and cited IDs. Hold invented/altered claims, unknown citations, malformed/oversized output and missing context. Render citation metadata from backend sources, never model-provided labels.
- [x] Test invented capabilities/pricing, citation laundering, malformed responses, whitespace-only quotation differences, context bounds and supported excerpts. Human approval is required even for supported claims.

**Commands after R05:**

```powershell
npm run check --prefix backend
npm test --prefix backend
```

Files: `services/ai/grounding.ts` and `test/grounding.test.ts`. This is the grounding prompt/checker foundation for O01/O02; it does not create or send outreach yet. The conservative first policy accepts verbatim excerpts with whitespace normalization, not arbitrary paraphrases. It checks supplied structured product claims, not every statement in arbitrary free-form prose; later draft integration must invoke it and keep the review gate.

**Acceptance:** Unsupported claims are held for review, not treated as facts.

### UI13: Knowledge search preview [ ]

- [x] Add authenticated `POST /api/knowledge/search`, accepting owned `profileId`, question, bounded limit and optional explicit document version IDs. Reject owner/model/threshold overrides.
- [x] Add local search to `/knowledge` with source/version labels, exact passages/locations, relevance scores, unprepared-source warnings, loading/error/no-match states. Reset results when switching profiles; only explicit submit searches. Frontend build passes.
- [ ] User browser review below.

**Commands after UI13 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

Files: `frontend/src/KnowledgeSearch.tsx` and `Knowledge.tsx`. Open **Product knowledge**, select a profile, save/open and prepare its current source, then ask a question covered by that source. Inspect passage text/source/version/location, then try an unrelated question. Add a new source version without preparing it: the screen must warn and must not use the older version. No Hunter/Groq request is needed. Leave this browser review unchecked until the user confirms.

**Acceptance / Your browser test:** Ask a question covered by the seeded documents and inspect its source passage. Ask an unrelated question and confirm a clear no-match state.


**Phase checks (developer CLI ingestion is optional; normal users use the preparation screen):**

```powershell
npm run db:migrate --prefix backend
npm run embeddings:check --prefix backend
# Optional only after setting the developer owner/document settings described in R03:
# npm run knowledge:ingest --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
```

## Phase 6: LangGraph workflow and tools

**Goal:** Coordinate tested services in one resumable sales run.

### G01: Shared graph state [x]

- [x] Use the installed LangGraph JS package and define typed state for owner/run/profile, ICP, leads, scores, reviews, drafts, replies, stage, usage, and safe error codes.
- [x] Keep IDs and compact facts in state; durable CRM records stay in PostgreSQL. Validate bounded lists, scores, and counters; reject unknown fields and identity changes in node updates.
- [x] Test valid initial and updated state, including a real LangGraph invocation with a fake node, invalid updates, independent checkpoint copies, and exhausted budgets. Four focused tests and all 98 regular tests pass; backend compilation passes.

**Acceptance:** Every node receives only the fields it needs and returns a valid update.

Files: `backend/src/services/ai/workflow-state.ts` (typed state, runtime checks, immutable identity, usage limits) and `backend/test/workflow-state.test.ts` (state and graph checks). This is the state foundation; production nodes, durable checkpoints, and workflow screens are later tasks. UUID validation does not establish ownership: nodes must still call owner-scoped services. Each future node must validate its update through the shared helper.

**Commands after G01 (repository root):**

```powershell
npm run check --prefix backend
npm test --prefix backend
```

**Your verification:** No new screen exists in G01. Browser verification remains pending at UI14 after the workflow API and screen are implemented.

**GitHub commands after G01:**

```powershell
git add -- AGENTS.md docs/TASKS.md progress.md backend/src/services/ai/workflow-state.ts backend/test/workflow-state.test.ts
git commit -m "G01: add validated LangGraph workflow state"
git push
```

### G02: ICP and lead-finding nodes [x]

- [x] Add an `icp` node that loads and validates the owned profile's explicitly selected ICP. Pause at `icp_review` if selection is missing; generation/selection remains available on the existing ICP screen.
- [x] Wrap saved candidate search in a `find_leads` node, bounded to three owned leads. Recheck the current selected ICP before finding.
- [x] Test node state updates through a real graph with fake services, and test the production adapters against the isolated database.

**Acceptance:** Fixed input produces an ICP ID and candidate lead IDs.

Files: `backend/src/services/workflow-nodes.service.ts`, `backend/test/workflow-nodes.test.ts`, and `backend/test/database/workflow-nodes.test.ts`. Shared state now includes `icp_review`; score labels match the existing scoring service (`High Fit`, `Medium Fit`, `Low Fit`). This node currently reads saved leads. Model-selected external company/contact tools belong to G04; no live discovery is implied by this task.

**Commands after G02 (repository root):**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
```

**Your verification:** Deferred to UI14; there is no workflow screen yet.

### G03: Qualification node and branches [x]

- [x] Wrap the existing qualification service in a `qualify` node; retain only IDs and compact rule scores in graph state.
- [x] Add the branch policy: fresh clear high fit or saved human approval -> draft ready; known medium/low fit -> finish; uncertainty -> fit review. Excluded, stale, rejected, and blocked qualifications cannot advance.
- [x] Test branch outcomes, mixed candidates, budget exhaustion before work, owner isolation, current ICP selection, repeated qualification IDs, saved approval, and later excluded evidence.

**Acceptance:** Uncertain leads never bypass review.

Files: the G02 node service/tests above. Four regular node tests and one isolated database integration test pass; backend compilation passes. These are tested node functions and routing policy; persistent graph wiring/resume is still G05. Outreach must recheck each candidate's qualification rather than treating a run-level `draft_ready` stage as permission for every lead.

**Commands after G03:**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
```

**Your verification:** Fit review and workflow screen checks remain pending at UI12/UI14.

### G04: Agent tools [x]

- [x] Expose validated `findLeads`, `scoreLead`, `retrieveKnowledge`, and `saveCrmActivity` LangChain tools.
- [x] Expose `searchCompanies` for model-selected Hunter research within per-run limits. External research is off by default and must be enabled when launching a run.
- [x] Expose `findBusinessContacts` and `verifyBusinessEmail`, reusing existing ownership, cache and provider allowance controls; no automatic imports or refreshes.
- [x] Persist call arguments, safe result summaries/references/source URLs, status, duration and time in owned run history. Never log provider errors, keys, emails, passages or prompts in the tool audit.
- [x] Give each tool a JSON input schema, explicit runtime validation, and whitelisted output validation. Owner/profile/ICP values come from backend closures.
- [x] Test malformed inputs/outputs, mocked model selection, external permission, exhausted budgets, tool deadlines, audit failures, durable call reservations and repeated CRM writes.

**Acceptance:** The model cannot invoke an unvalidated database action.

Files: `validators/agent-tools.validation.ts`, `services/ai/agent-tools.ts`, `services/agent-tool-services.service.ts`, `services/workflow-history.service.ts`, and corresponding regular/database tests. Model decisions use the existing bounded JSON model adapter, then invoke a real validated LangChain tool. This does not require an MCP server. Companies and contacts still require the existing human save/import actions; the graph pauses for those reviews.

**Commands after G04:**

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
```

**Your verification:** Live Hunter/Groq tool selection remains pending. Do not enable external research during a free, saved-lead-only check. No live provider calls were made by automated checks.

### G05: Failure and pause/resume [x]

**Dependency resolved:** The user installed `@langchain/langgraph-checkpoint-postgres@1.1.4`; the agent verified it with `npm ls`. The earlier registry `EACCES` blocker is resolved. Migration `20261201000900_workflow_runs` is applied to development and test databases. `workflows:setup` succeeded in development; the database test prepares its separate checkpoint schema.

**Completed installation command (repository root):**

```powershell
npm install --prefix backend --save-exact @langchain/langgraph-checkpoint-postgres
```

The failed attempt used `--fetch-retries=0 --fetch-timeout=20000` to bound the network attempt. The command above performs the same install using normal npm defaults. No live Hunter/Groq request is involved. The adapter is the durable storage prerequisite described in the [LangGraph persistence documentation](https://docs.langchain.com/oss/javascript/langgraph/persistence).

- [x] Bound model calls (20 seconds) and tools (35 seconds), with zero automatic provider retries. An incomplete persisted call blocks automatic replay; a completed call reuses saved references.
- [x] Enforce 30 graph steps, 3 leads, 6 model calls, 10 tool calls and monotonic resume/usage counts. Fail safely when a limit is exhausted.
- [x] Persist graph checkpoints in PostgreSQL schema `salesgenie_graph` before human review. Keep Prisma run/event tables in `public`.
- [x] Resume using a stored decision, with unique event keys, version checks and worker leases. Test a fresh Node process, a reconstructed checkpointer, expired-lease recovery, duplicate resume and repeated CRM activity writes.

**Acceptance:** A resumed run does not repeat a CRM activity.

Files: `services/ai/sales-graph.ts`, `services/workflow-checkpoints.service.ts`, `services/workflow-executor.service.ts`, `workflows-setup.ts`, Prisma models/migration, `test/sales-graph.test.ts`, and `test/helpers/workflow-restart.ts`. Underlying provider adapters also bound their requests. A tool deadline stops the graph and prevents automatic retries; an already issued provider request can still finish and save normalized evidence through its existing service.

**Commands after G05 (run setup once per fresh database):**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run workflows:setup --prefix backend
npm run test:db --prefix backend
```

### G06: Workflow API [x]

- [x] Add `POST /api/workflows` returning HTTP 202 and a run ID, with a client UUID request key for duplicate-safe starts.
- [x] Add owned list/detail routes returning compact stage, status, usage, and the latest 100 safe events.
- [x] Test authentication, ownership, invalid input, duplicate starts, progress, missing model failure, and unknown IDs against the isolated database.

**Acceptance:** Manager can see where a run stopped and why.

Files: `validators/workflows.validation.ts`, `services/workflows.service.ts`, `controllers/workflows.controller.ts`, `routes/workflows.routes.ts`, `app.ts`, error middleware, and `test/database/workflows.test.ts`.

**Commands after G06:**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
```

### G07: Resume route and run execution [x]

- [x] Add `POST /api/workflows/:runId/resume`, requiring an expected version and a saved fit decision for fit-review pauses. ICP and research pauses reference their saved profile/research workflow instead.
- [x] Queue runs outside the HTTP response lifecycle; a two-job polling worker in `server.ts` persists statuses and recovers expired leases. Do not invent decisions when recovering a paused checkpoint.
- [x] Test invalid decision/run combinations, repeated resume, concurrent claims, actual process restart, expired leases, and mocked research pause/resume without repeated provider use.

**Acceptance:** Start returns promptly; an approved paused run resumes once after restart.

Files: workflow route/controller/service and executor above; `server.ts` starts/stops the worker. Workers recover terminated leases after up to 60 seconds. A default run uses saved leads and makes no Hunter/Groq call. Until O06, `draft_ready` finishes qualification without generating or sending outreach.

**Commands after G07:**

```powershell
npm run test:db --prefix backend
npm run dev --prefix backend
```

### UI14: Workflow launch and progress [ ]

- [x] Build `/workflows` with business profile/current selected ICP, explicit external-research checkbox, start action, and saved-run list.
- [x] Show `/workflows/:runId` with stage, events, errors, usage, review links, and resume action using a stored fit decision.
- [x] Poll every two seconds while queued/running; stop on pause/completion/failure, request error, or page exit. Frontend build passes.
- [ ] Your browser verification: perform the checkpoint below and confirm it works.

**Acceptance / Your browser test:** Start a run, watch its stages, open an uncertain-lead review, and resume after deciding. Refresh the run and verify stored progress remains visible.

**Commands after UI14 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open http://127.0.0.1:5173/workflows. First keep Hunter research **off**. Choose an existing profile with a selected ICP and saved leads; start, inspect the history, decide any pending fit reviews, then resume. Refresh the page and restart the backend to confirm the saved run remains. Try another account: it must not see the run. A profile without a selected ICP must pause for selection. **Optional live review, only when you choose:** enable research on a new run; confirm provider allowance and saved company/contact review pauses. No email/SMS is sent.


**Phase check:**

```powershell
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
# Manually: start workflow -> inspect run -> review uncertain lead -> inspect resumed run
```

## Phase 7: Outreach drafts and simulated replies

**Goal:** Review a sourced draft, simulate contact, and enforce opt-outs.

### O01: Generate a draft [x]

- [x] Build a LangChain prompt from eligible qualification facts and locally retrieved product knowledge.
- [x] Validate tone, subject/CTA choices and exact source excerpts; backend templates render the final subject/body and stored recipient facts.
- [x] Save supported drafts as `pending_review`; save unsupported or missing-source drafts as `held`, without displaying invented product claims or allowing approval.

**Acceptance:** No draft automatically sends a message.

Files: `services/ai/outreach.ts`, `services/outreach-drafts.service.ts`, `validators/outreach.validation.ts`, and `test/outreach.test.ts`. Generation uses a request UUID to prevent duplicate model calls; an interrupted/failed generation needs a new explicit request. Product-source and qualification fingerprints detect stale drafts.

**Commands after O01:**

```powershell
npm test --prefix backend
```

### O02: Draft API and review [x]

- [x] Add `POST /api/leads/:leadId/outreach-drafts`.
- [x] Add owned list/detail draft routes.
- [x] Add `PATCH /api/outreach-drafts/:draftId/review` for reasoned approve/reject decisions; held and stale drafts cannot be approved.
- [x] Test authentication, ownership, injected fields, duplicate generation/reviews, source changes, unsupported output and opt-out gates with mocked models/embeddings.

**Acceptance:** Only an authenticated reviewer can approve a draft.

Files: separate outreach draft routes/controllers/services, Prisma `OutreachDraft` model and migration `20261201001000_outreach_drafts`, error middleware, and `test/database/outreach.test.ts`. The migration also establishes suppression storage needed by drafting gates; reply-driven opt-out handling is O05.

**Commands after O02:**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run test:db --prefix backend
```

### UI15: Draft reading and approval [ ]

- [x] Show generated draft subject/body, supporting source versions, stale/held state and saved review reasons on lead detail.
- [x] Add qualification selection, generate, approve, and reject actions using the draft routes. Frontend build passes.
- [ ] Your browser verification remains pending.

**Acceptance / Your browser test:** Generate and inspect a draft, follow its source references, reject it, and approve another. Refresh to verify the saved decisions.

**Commands after UI15 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open an eligible lead. Prepare product knowledge first, reload the draft section after qualifying/reviewing fit, choose a current qualification and generate a draft. This explicit generation can use one Groq request. Check source excerpts, save an approval/rejection reason, and refresh. Add a newer source version and confirm the old draft becomes stale. Missing/unprepared product knowledge should hold generation.


### O03: Simulate contact [x]

- [x] Add authenticated simulation POST and saved-simulation GET routes.
- [x] Record one `simulated_contact` CRM activity per approved draft, including an explicit simulation label and recipient hash.
- [x] Recheck current qualification, product sources and suppression under transaction locks; block unapproved/stale/suppressed contact.
- [x] Verify duplicate requests return one stored activity. The implementation imports no email/SMS client and performs database writes only.

**Acceptance:** The activity clearly says `simulated`.

Files: `services/simulated-contact.service.ts`, outreach routes/controller, and the outreach database test. Knowledge deletion now uses the same profile lock as creation and drafting, preventing source changes during a contact decision.

**Commands after O03:**

```powershell
npm run test:db --prefix backend
```

### UI16: Simulated contact action [ ]

- [x] Add a clearly labeled Simulate contact button for approved drafts.
- [x] Read and display the saved simulation result; disable completed or ineligible actions. Frontend build passes.
- [ ] Your browser verification remains pending.

**Acceptance / Your browser test:** Try an unapproved draft, then an approved draft. Only the approved action succeeds and is visibly labeled simulated.

**Commands after UI16:**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open the lead's approved draft, click **Simulate contact**, and reload. The activity should remain labelled simulated and should appear once.


### O04: Submit and classify replies [x]

**Verified:** Reply API, conservative rules, optional model suggestions, response storage and owner-scoped review routes are implemented. Six focused draft/reply tests, all 26 database tests and frontend build pass. The user restarted Docker and resolved the test-database availability blocker.

- [x] Add POST/GET `/api/leads/:leadId/responses`, attached to an owned simulated-contact activity and protected against duplicate request IDs.
- [x] Classify clear Interested, Not Interested, Follow-up Required and Unsubscribe replies using conservative rules; ambiguous replies stay `review_needed`. Optional bounded model advice is a suggestion requiring human review.
- [x] Test clear/ambiguous/contradictory replies, invalid model advice, injected fields, ownership, duplicate requests and saved human decisions.

**Acceptance:** The reply remains attached to the correct lead and activity.

**Commands after O04:**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
```

### O05: Suppress and follow up [x]

- [x] Store normalized recipient-hash opt-outs in the same transaction as reply/CRM updates, before later outreach decisions.
- [x] Block drafting and simulated contact across runs; preserve suppression when the lead is deleted and recreated. Test this against PostgreSQL.
- [x] Add owned follow-up/ambiguous-reply review list and decision routes; save a reason and resolved intent. No review automatically sends a message.

**Acceptance:** An Unsubscribe reply prevents future outreach actions.

Files: `services/ai/reply-classification.ts`, `validators/responses.validation.ts`, separate response routes/controllers/services, `services/suppression.service.ts`, `services/crm-update.service.ts`, and the outreach/reply tests. Migration `20261201001100_simulated_responses` adds responses, follow-up reviews, simulated opportunities and CRM stage. The CRM update service is already transactional/idempotent; its LangGraph node remains O08.

**Commands after O05:**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run test:db --prefix backend
```

### UI17: Simulated reply and suppression [ ]

- [x] Add a simulated reply form and saved classification on lead details; select an existing simulated-contact activity first.
- [x] Add `/reply-reviews`, saved review reasons/resolved intents, and opt-out labels with blocked outreach controls. Frontend build passes.
- [ ] Your browser verification remains pending.

**Acceptance / Your browser test:** Submit Interested, an ambiguous reply, and Unsubscribe on separate demo leads. Confirm the right status and that an opted-out lead cannot create or simulate further outreach.

**Commands after UI17 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

On lead details, first approve a sourced draft and simulate contact. Reload the reply section, choose that activity and submit a demo reply. Try `I'm interested, schedule a call`, `What does that mean?`, `Reach out next month`, and `Please unsubscribe me` on suitable separate demo leads. Resolve an ambiguous reply at `/reply-reviews`; an opt-out must block new drafts/contact. Browser and live-model checks remain yours to confirm.


### O06: Connect outreach to LangGraph [x]

- [x] Add OutreachAgent nodes using deterministic run/qualification request IDs and the existing sourced-draft service. Enable this with the separate **Prepare outreach drafts** launch option; default fit-only runs remain free of provider calls.
- [x] Pause for every draft decision, then simulate contact only for approved, current, unsuppressed drafts. Rejected or newly blocked candidates cannot advance.
- [x] Test pending/approved/rejected/suppressed branches, model budgets and an actual PostgreSQL workflow with fake Groq/local embeddings.

**Acceptance:** A workflow reaches an approved simulated contact without bypassing review.

Files: `services/workflow-engagement.service.ts`, graph/executor/services/validators, `test/workflow-engagement.test.ts` and extended outreach database tests. Migration `20261201001200_workflow_outreach_options` adds the explicit run option and draft model-attempt counter. Completed draft reservations are reused after checkpoint replay; interrupted generation is held as a failed draft instead of automatically calling the model again.

**Commands after O06:**

```powershell
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
```

**Your browser verification (pending):** Start a new workflow with **Prepare outreach drafts** enabled and Hunter research off. This explicitly permits Groq draft generation. Resolve any fit review, approve/reject the run's drafts on their lead pages, then resume. Confirm simulation waits for the saved draft decisions.

### O07: Connect response handling to LangGraph [x]

- [x] Add ResponseAgent nodes that consume the saved response service classification for this owned run, without repeating its model advice on resume.
- [x] Pause after contact for a new simulated reply; retain interested, uninterested, follow-up, opt-out and uncertain outcomes. Pause unresolved reply/follow-up reviews before completion.
- [x] Test all intent branches, missing reply rejection, stored-review references, and graph outcomes containing only response/lead IDs and classification.

**Acceptance:** Submitted replies move the corresponding run to the correct next stage.

Files: engagement service, shared state, workflow resume validation/service and workflow screen. Reply submission remains explicit on lead details. Resolve ambiguous/follow-up items at `/reply-reviews`, then resume the matching run. Older fit-only checkpoint states accept an absent reply-outcomes list as empty.

**Commands after O07:**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
npm run build --prefix frontend
```

**Your browser verification (pending):** After simulated contact, save a reply on the run's lead using its recorded simulation activity. Return to the workflow and resume. Try a clear intent and an ambiguous reply; the latter must wait for a saved reply-review decision.

### O08: CRM update node [x]

- [x] Add CRMUpdateAgent nodes using the transactional outcome service, scoped by owner/run/response and current recipient identity.
- [x] Persist lead stage, one simulated opportunity per owner/lead and opt-out suppression before later outreach. Keep response and review activities idempotent.
- [x] Verify a complete draft -> approval -> simulated contact -> reply -> graph completion run against PostgreSQL; duplicate retries keep one opportunity and one activity per response action. Timeline/dashboard presentation is Phase 8.

**Acceptance:** A complete multi-agent run updates CRM once per action.

Files: `services/crm-update.service.ts`, workflow engagement nodes and tests. Opportunity results are explicitly simulated; no conversion/revenue is claimed. Model attempts are conservatively reserved before generation and bounded per graph run; user-triggered standalone reply advice is separate from the graph's generation budget.

**Commands after O08:**

```powershell
npm run test:db --prefix backend
npm run build --prefix frontend
```

**Your browser verification (pending):** Finish an interested-response workflow, refresh/retry, and inspect the CRM activity/summary after Phase 8. It must show one simulated opportunity and one copy of each action. Repeat with an opt-out and confirm further outreach is blocked.

**Phase check:**

```powershell
npm run db:migrate --prefix backend
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
# Manually: generate -> review -> simulate -> submit Unsubscribe -> verify new draft blocked
```

## Phase 8: Dashboard and final visual polish

**Status:** Implementation and automated checks complete. User browser acceptance remains pending. The user approved the updated Studio HTML direction on 2026-12-01 and authorized applying it to React.

### C01: CRM timeline and summary API [x]

- [x] Add authenticated `GET /api/leads/:leadId/activities`, newest first with bounded pagination.
- [x] Add owner-scoped `GET /api/dashboard/summary` for fit, contacts, replies, opportunities and review queues.
- [x] Test private records, distinct contact counts, simulated labels, pagination and rejection of caller-supplied owner queries.
- [x] Verify real full-flow dashboard totals, timeline event types and opt-out effects with PostgreSQL and mocked providers.

Files: `backend/src/routes/crm-reporting.routes.ts`, `controllers/crm-reporting.controller.ts`, `services/crm-reporting.service.ts`, `backend/test/database/crm-reporting.test.ts`, and extended `outreach.test.ts`.

**Commands after C01:**

```powershell
npm run test:db --prefix backend
```

### UI18: Lead activity timeline [x]

- [x] Show saved qualifications, review decisions, drafts, simulated contacts and replies with timestamps on lead details.
- [x] Add pagination, refresh, empty/error states and simulation labels.
- [ ] **Your browser test:** Open a lead used in a workflow. Confirm newest-first order, one event per logical action and working Newer/Older/Refresh controls.

File: `frontend/src/Timeline.tsx`, mounted in `Crm.tsx`.

**Commands after UI18 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

### C06: Dashboard summary [x]

- [x] Build `/dashboard` using real owned totals and links to leads, workflows and review items.
- [x] Label simulated outcomes and refresh on demand/window focus; provide an empty-workspace next step.
- [x] Verify counts before/after interested replies, retries and unsubscribe in PostgreSQL integration tests.
- [ ] **Your browser test:** Complete a demo action, refresh totals and compare with lead activity. Confirm opted-out leads cannot count as active opportunities.

File: `frontend/src/Dashboard.tsx`.

**Commands after C06 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

### C07: Studio design implementation [x]

- [x] Prepare and refine the HTML design; user approved the guide-based Studio preview and Light/Dark modes.
- [x] Apply the design to React: public homepage, shared workspace navigation, authentication and existing feature screens.
- [x] Use Onest, semantic Tailwind 4 color tokens, theme-aware surfaces, pill controls and responsive layouts. Preserve working API flows.
- [x] Add persistent Light/Dark controls, visible focus styles and reduced-motion-aware landing animations with cleanup.
- [x] Serve fonts locally with their license. Keep public homepage rendering independent of session/API availability.
- [x] Run the production build and actual React render checks: 13 screens in two themes, 26 renders. No application/provider requests in these render checks.
- [x] Remove the obsolete design-preview folder at the user's request. Preserve their guide as `docs/DESIGN_GUIDE.md`.
- [ ] **Your browser test:** Review desktop/mobile, keyboard navigation, appearance persistence, login/logout, validation, empty states and error recovery. Server render checks do not replace a browser walkthrough.

Files: `frontend/src/Landing.tsx`, `Theme.tsx`, `lib/motion.ts`, `components/CrmPage.tsx`, `Auth.tsx`, `App.tsx`, `index.css`, themed feature screens, `frontend/public/fonts/`, `frontend/check-ui.mjs`.

**Commands after C07:**

```powershell
npm run build --prefix frontend
npm run test:ui --prefix frontend
# Separate terminals for your browser check:
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open `http://127.0.0.1:5173/` for the public homepage and `/dashboard` for the protected workspace. Onest and Lenis are already installed; no repeat install is needed.

**Phase 8 verification:** 124 regular backend tests and 28 isolated database tests pass; frontend build and 26 server renders pass. Extended full-flow reporting assertions also pass. User browser/live checks remain pending.

## Phase 9: Evaluation, security and project deliverables

**Status:** Implementation, evaluation tooling, security review, CI configuration, demo fixtures, report and presentation prepared. Real evaluation, browser rehearsal, hosted CI confirmation and Office layout review remain user tasks. No live Hunter/Groq verification was performed.

### E01: Label and measure lead fit [ ]

- [x] Build an isolated CSV evaluation path using `backend/evaluation/lead-mapping.ts`, strict CSV parsing and bounded file sizes.
- [x] Keep evaluation out of application discovery/CRM; preserve absent company size as unknown.
- [x] Add `eval:leads` metrics: confusion counts, precision, recall, F1 and accuracy; undefined ratios are null.
- [x] Validate separate development/held-out labels, reject duplicate contacts/labels and support separately recorded full-flow predictions on matching IDs.
- [x] Run the 12-case synthetic harness without providers or database writes. Label the repeated simple scenarios as harness checks, not real quality results.
- [ ] **Your evaluation:** Confirm permitted dataset use, create independent labels and freeze a real held-out sample.
- [ ] **Your evaluation:** Compare rule baseline with recorded full-flow decisions on that same sample; record reviewer involvement and model/version details.

Files: `backend/evaluation/metrics.ts`, `evaluate-leads.ts`, `backend/src/eval-leads.ts`, `backend/test/evaluation.test.ts`; method and input schemas in `docs/EVALUATION.md`.

**Commands after E01:**

```powershell
npm run eval:leads --prefix backend
# Only after permitted use and private labels are ready, from backend/:
npm run eval:leads -- --csv evaluation/private/sample.csv --labels evaluation/private/labels.json --icp evaluation/private/icp.json --permission confirmed
```

**Acceptance:** Real-data metrics remain pending. Synthetic metrics include their sample/confusion counts and are not presented as measured lead quality.

### E02: Evaluate drafts and failures [ ]

- [x] Define a human 1–5 rubric for relevance, personalization, source support, tone and call to action.
- [x] Add `eval:drafts` to aggregate human-provided ratings, measured durations, model calls, estimated costs and failures.
- [x] Exercise malformed/missing model output, timeouts, retry, ambiguity, opt-out, persistence and stale/restart behavior with mocked providers.
- [ ] **Your evaluation:** Rate actual reviewed drafts independently and collect observed duration/usage/cost. No real ratings or live cost results have been invented.

Files: `backend/evaluation/draft-rubric.ts`, `backend/src/eval-drafts.ts`, regular/database suites and `docs/EVALUATION.md`.

**Commands after E02:**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
# After creating your private ratings file:
npm run eval:drafts --prefix backend -- evaluation/private/draft-ratings.json
```

### E03: Security and privacy review [x]

- [x] Review sessions/expiry, ownership, origin validation, secret/error handling and bounded input/tool/model use.
- [x] Add API-wide no-store, nosniff and frame-denial headers; disable Express version disclosure.
- [x] Test unauthorized/cross-origin writes and duplicate cookies; retain existing owner-isolation and suppression tests.
- [x] Keep raw CSV/private evaluation files ignored; record that permitted use is unconfirmed and refrain from evaluating it.
- [x] Document concrete local/production limitations, including shared rate limits, account recovery, retention/checkpoint cleanup and deployment settings.

Files: `backend/src/middleware/security.middleware.ts`, `backend/src/app.ts`, `backend/test/security.test.ts`, `docs/SECURITY.md`.

**Commands after E03:**

```powershell
npm test --prefix backend
npm run test:db --prefix backend
```

### E04: GitHub automated checks [ ]

- [x] Add lockfile-based backend/frontend installs, type checks, regular tests, isolated pgvector database checks, frontend build and UI render checks.
- [x] Include synthetic evaluation and demo preview with no Hunter/Groq secrets in jobs.
- [x] Verify equivalent local checks; increase the full database test-process deadline to 180 seconds for slower machines. Provider deadlines stay unchanged.
- [x] Diagnose GitHub runs #1/#2 failing during backend install: ONNX Runtime attempted an optional CUDA asset download that returned 404. Set `ONNXRUNTIME_NODE_INSTALL_CUDA: skip` in the job environment for CPU-only installation. Hosted confirmation requires a new push.
- [ ] **Your GitHub check:** After pushing, confirm the Project checks workflow passes. Hosted Actions execution has not been claimed.

File: `.github/workflows/checks.yml`.

**Commands after E04:**

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
npm run build --prefix frontend
npm run test:ui --prefix frontend
```

### P01: Repeatable demo seed [x]

- [x] Add an owner-scoped demo seed: one fictional product profile, prewritten selected ICP, three synthetic contacts and two knowledge sources.
- [x] Use deterministic IDs and transactional, non-destructive reseeding that preserves progress. Reject conflicts instead of replacing unrelated records.
- [x] Test reruns and separate users in the isolated database; run the CLI read-only preview.
- [x] Document registering an ordinary account and setting DEMO_OWNER_EMAIL without storing a password.
- [ ] **Your setup:** Set DEMO_OWNER_EMAIL to your registered demo account and run the actual application seed. It has not been run on your development CRM by the agent.

Files: `backend/src/services/demo-seed.service.ts`, `backend/src/demo-seed.ts`, `backend/test/database/demo-seed.test.ts`, `docs/DEMO.md`.

**Commands after P01:**

```powershell
npm run demo:seed:preview --prefix backend
# After setting DEMO_OWNER_EMAIL in backend/.env:
npm run demo:seed --prefix backend
```

### P02: End-to-end rehearsal [ ]

- [x] Exercise actual graph → draft approval → simulated contact → reply → CRM update against PostgreSQL with fake providers.
- [x] Verify retry idempotency, timeline/dashboard effects and persistent opt-out in automated checks.
- [x] Write exact browser rehearsal steps and expected checkpoints in `docs/DEMO.md`.
- [ ] **Your browser test:** Rehearse login/profile/ICP, saved-lead fit review, knowledge preparation, sourced draft, simulated reply and dashboard. Model-enabled steps need your explicitly chosen Groq use.
- [ ] Record actual observed browser output and any live-provider duration/usage in the report/evidence ledger. Live Hunter research remains optional and explicit.

**Commands after P02 (separate terminals):**

```powershell
npm run dev --prefix backend
npm run dev --prefix frontend
```

### P03: Final evaluation report and deployment decision [ ]

- [x] Write implementation, evaluation method, synthetic baseline counts, automated evidence, cost scope and limitations.
- [x] Document the existing local Docker + npm demonstration setup; no public deployment is made.
- [ ] **Your course decision:** Confirm whether local demonstration meets the course or hosting is required.
- [ ] Add real evaluation/human ratings and the observed rehearsal result before calling the evaluation/submission complete.

Files: `docs/PROJECT_REPORT.md`, `docs/deliverables/verification.json`, `docs/DEMO.md`, `docs/SECURITY.md`.

**Commands after P03:**

```powershell
npm run eval:leads --prefix backend
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
```

### P04: Written project report [x]

**Rebuilt after failed user review:** The manual Office generator was replaced with python-docx and ReportLab. Automated checks pass. The user accepted the rebuilt deliverables in chat.

- [x] Restructure the source into a cover, abstract, contents, seven numbered chapters, references and reproduction appendix.
- [x] Add requirements/verification tables and architecture, logical-data-model and RAG diagrams.
- [x] Generate editable DOCX and an 18-page PDF with running headers, page numbers and paginated PDF contents.
- [x] Reopen the DOCX with python-docx and render all PDF pages through Windows.Data.Pdf; inspect actual page previews and fix an orphan heading.
- [x] User accepted the rebuilt report. Course-required identification and real evaluation results can still be added before submission.

**Commands after P04:**

```powershell
python -m pip install -r requirements-documents.txt
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
Start-Process ".\docs\deliverables\SalesGenie-Project-Report.pdf"
Start-Process ".\docs\deliverables\SalesGenie-Project-Report.docx"
```

### P05: Project presentation [x]

**Rebuilt after failed user review:** The deck now uses python-pptx and has a PDF copy. Native Office automation failed even when saving a new blank control deck in this environment, so no native Office opening success is claimed.

- [x] Rebuild 18 editable widescreen slides with clearer academic titles, architecture/workflow layouts, qualification weights, references and presenter notes.
- [x] Generate a PDF from the shared layout; detect and correct overflowing text.
- [x] Reopen the PPTX with python-pptx; check all slide bounds and notes.
- [x] Render all 18 PDF slides through Windows.Data.Pdf and inspect actual rendered previews; no text overflow remains.
- [x] User accepted the rebuilt presentation. Presentation rehearsal remains part of P02.

**Commands after P05:**

```powershell
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
Start-Process ".\docs\deliverables\SalesGenie-Presentation.pdf"
Start-Process ".\docs\deliverables\SalesGenie-Presentation.pptx"
```

### P06: Evaluation and deliverables handoff [x]

- [x] Provide independent-label methodology, private input schemas, draft rubric and measurement commands.
- [x] Save an evidence ledger that labels synthetic checks, zero live calls and all remaining human reviews.
- [x] Provide reproduction, document-generation and rehearsal instructions without invented evaluation results.
- [ ] **Your final acceptance:** Complete E01/E02/P02/P03 and the Office/browser/GitHub checks above before treating the course submission as finished.

Files: `docs/DELIVERABLES.md`, `docs/EVALUATION.md`, `docs/DEMO.md`, `docs/deliverables/README.md` and `verification.json`.

**Commands after P06:**

```powershell
python scripts/validate-deliverables.py
npm run eval:leads --prefix backend
```

## Phase 10: Campaign autonomy (implemented; user reviews pending)

The earlier phases implemented the individual features. This phase connects them into the normal agent-led campaign described in `docs/AUTONOMY_PLAN.md`. Its checkboxes do not imply live-provider or browser acceptance.

### A01: Campaign controls
- [x] Add stored automatic mode and a lead goal of 1–3; retain step-by-step mode.
- [x] Apply the migration and expose explicit research/draft permissions in the campaign form.
- [x] Verify defaults, invalid input and retry compatibility in automated tests.

Commands: `npm run db:migrate --prefix backend`; `npm run db:generate --prefix backend`; `npm test --prefix backend`.

### A02: Reuse suitable saved leads
- [x] Rank owned leads using current ICP facts instead of selecting the newest records.
- [x] Exclude opted-out/contacted leads; inspect freshness and unknown facts.
- [x] Test ranking, suppression, stale evidence and reuse without a provider call.

Commands: `npm test --prefix backend`; `npm run test:db --prefix backend`.

### A03: Research and save leads automatically
- [x] Supply ICP, saved evidence, earlier tool results and allowances to the research decision model.
- [x] Save provider-returned companies/contacts automatically in campaign mode with provenance and a bounded goal.
- [x] Preserve manual import as an optional fallback and replay saved tool outcomes after restart.
- [x] Verify mocked search/contact discovery, duplicate handling, ownership and budget limits.

Commands: `npm test --prefix backend`; `npm run test:db --prefix backend`.

### A04: Prepare product knowledge
- [x] Create a traceable source from the user's business description and notes.
- [x] Prepare current source embeddings before automatic drafting; retain additional product documents.
- [x] Verify source ownership, repeat preparation and grounded drafting with fake embeddings.

Commands: `npm run embeddings:check --prefix backend`; `npm run test:db --prefix backend`.

### A05: Continue after saved decisions
- [x] Add worker checks that queue eligible automatic runs after saved fit/draft/reply decisions.
- [x] Keep unresolved reviews paused; never create an approval automatically.
- [x] Verify pending, resolved and duplicate continuation cases.

Commands: `npm test --prefix backend`; `npm run test:db --prefix backend`.

### A06: Grounded response drafts
- [x] Link follow-up drafts to saved replies and retrieve product passages for the reply's question.
- [x] Add review and simulated-contact stages for one bounded follow-up batch.
- [x] Recheck reply eligibility, suppression and source freshness before approval/contact.
- [x] Verify supported/unsupported replies, review pauses, model budget and restart behavior.

Commands: `npm run db:migrate --prefix backend`; `npm test --prefix backend`; `npm run test:db --prefix backend`.

### A07: Campaign screens
- [x] Make agent campaigns the primary lead-finding action; keep manual entry available.
- [x] Show decision summaries and automatic-continuation guidance.
- [x] Finish navigation wording and run frontend checks.
- [ ] **Your browser review:** Start with an empty CRM, select a profile/ICP, inspect the lead goal and permissions, then review campaign activity and saved lead provenance. Live Hunter use is your choice and consumes allowance.

Commands (separate terminals): `npm run dev --prefix backend`; `npm run dev --prefix frontend`.
Build checks: `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### A08: End-to-end verification and documentation
- [x] Run mocked campaign → automatic saved leads → qualification → sourced draft → saved review → simulated reply → grounded follow-up → CRM tests.
- [x] Confirm reuse, ownership, duplicate prevention, limits and restart handling.
- [x] Update architecture, requirements, demo and deliverables to match verified behavior; regenerated DOCX/PPTX reopen and all 36 PDF pages render.
- [ ] **Your acceptance:** Review the working campaign and remaining human evaluation/rehearsal tasks. External messages remain simulated.

Commands: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### A09: One-button combined lead discovery (implemented; browser review pending)

- [x] Add **Find leads** directly to the selected ICP and Leads page; move manual company/import tools under optional controls.
- [x] Persist a combined-search policy: up to two suitable saved leads plus one Hunter contact, even if enough saved leads exist.
- [x] Limit this mode to one company result and one contact lookup; prevent extra email-verification calls and duplicate imports.
- [x] Display contact names, email addresses, companies and roles automatically from saved records. Refresh the main Leads list while open and restore the current search after a page reload.
- [x] Apply migration `20261202000300_combined_lead_discovery` and regenerate Prisma.
- [x] Verify combined discovery and automatic visibility through the Leads API with mocked Hunter; backend/frontend checks passed.
- [ ] **Your browser review:** Open Leads, select the business with a selected ICP, click **Find leads**, and watch saved contacts appear without Save company/Import contact actions. Default Hunter allowance is up to one company search and one contact lookup. A cache hit can avoid live requests; empty/duplicate results can reduce the batch. Review uncertain fit before outreach.

Commands after A09:

```powershell
npm run db:migrate --prefix backend
npm run db:generate --prefix backend
npm test --prefix backend
npm run test:db --prefix backend
npm run build --prefix frontend
npm run test:ui --prefix frontend
```

Start in separate terminals: `npm run dev --prefix backend` and `npm run dev --prefix frontend`. No live Hunter verification is performed by the agent.

### A10: Delete owned leads (implemented; browser review pending)

- [x] Add `DELETE /api/leads/:leadId` through route/controller/service layers; derive ownership from the session.
- [x] Add **Delete lead** on list rows and lead details with confirmation, busy/error states and immediate list refresh.
- [x] Preserve owner-level opt-out hashes while database cascades remove the lead's related CRM records; remove deleted contacts from the current search results.
- [x] Verify unauthenticated/cross-user deletion is denied, malformed IDs return 404, body owner injection is rejected and deleting twice is safe.
- [ ] **Your browser review:** Cancel a deletion first; the lead must remain. Confirm deletion of a disposable test lead, refresh and check that it is absent. Deletion is permanent; it is not a new opt-out instruction.

Commands: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### E03: Real CSV diagnostic evaluation (measured; independent review pending)

- [x] Audit all source rows and encoding; preserve an immutable source hash and keep contacts private.
- [x] Freeze a written business target and reference-label worksheet before predictions; disclose assistant annotation and pending independent human review.
- [x] Evaluate a fixed development/held-out sample using actual CSV facts; report confusion matrices, precision, recall, F1, accuracy and review coverage without inventing missing company size.
- [x] Add measured aggregate results and limitations to the English report and presentation; regenerated Office files reopen and the 20-slide PDF has no detected text overflow.
- [ ] **Your review:** Inspect the private label worksheet and generated drafts. Assistant-authored reference labels are provisional, not independent human ground truth.

Commands: `python scripts/prepare-dataset-evaluation.py`; `node --experimental-strip-types scripts/record-real-evaluation.mjs`.

### E04: Saved live-provider evaluation demo (completed; browser/human review pending)

- [x] Create two ordinary local demo accounts with credentials documented in `.env.example`; verify password login and owner isolation.
- [x] Generate one real Groq ICP and persist it under the primary account.
- [x] Run a bounded campaign: one Hunter company search and one contact lookup saved one real Hunter contact alongside two synthetic reuse fixtures. Three selected leads pause at one fit review.
- [x] Verify real cached 384-dimension embeddings and local RAG: one supported question retrieves a cited passage (similarity 0.655); an unsupported pricing/guarantee question safely returns no match.
- [x] Fix production draft retrieval to include the owned business description alongside recipient facts or the reply. Actual MiniLM preflight changed from 0/4 matches to 4/4 matches (similarity 0.900–0.915), without lowering the source threshold. No provider calls were used for this check.
- [x] Verify four source-backed drafts, five claim/citation pairs, labelled automated approvals, three reply branches, one follow-up, CRM opportunity, opt-out and completed-run replay blocking.
- [x] Check each terminal stage, update test evidence, and regenerate the English 18-page report and 20-slide presentation; both Office files reopen with their libraries and all 38 PDF pages render.
- [x] Verify backend/frontend startup and the frontend proxy: real login, three saved leads, dashboard counts and completed workflow read successfully; no provider calls.
- [ ] **Your browser review:** Log in to both accounts and inspect the saved demo. Check readability/relevance personally; no independent draft-quality ratings will be invented.

Commands from root: `node --experimental-strip-types backend/src/evaluation-demo.ts setup`; `node --experimental-strip-types backend/src/evaluation-demo.ts icp`; `node --experimental-strip-types backend/src/evaluation-demo.ts research`; `node --experimental-strip-types backend/src/evaluation-demo.ts knowledge`; `node --experimental-strip-types backend/src/evaluation-demo.ts engagement`; `node --experimental-strip-types backend/src/evaluation-demo.ts verify`; `node scripts/record-live-demo.mjs`. Flags such as `--retry` must use direct Node on this PowerShell installation; npm forwarding omitted them. Live Hunter/Groq execution explicitly authorized by the user for this evaluation only; no real messages are sent. The engagement stage saves explicitly labelled automated evaluation reviews so simulated downstream branches can be exercised; independent human quality review remains pending.

### CI02: Presentation layout on GitHub Linux runners

- [x] Inspect failed push run 46860189701: application checks passed; slide 17 caption overflow failed document validation.
- [x] Shorten the narrow demonstration-card caption and regenerate the presentation without weakening layout validation.
- [x] Reproduce the original 57.6-point caption overflow with the portable fallback font; verify the updated 20-slide deck has no overflow. Office package and PDF validation pass locally.
- [ ] **After your next push:** Confirm the GitHub Project checks run passes on Ubuntu.

Commands: `python scripts/generate-deliverables.py`; `python scripts/validate-deliverables.py`.

### EX05: Free company discovery limits (implemented and automated checks passed; browser review pending)

- [x] Request up to 100 companies per Discover call by default; validate and preserve all returned companies in live and saved results. No paid pagination.
- [x] Remove application daily/monthly discovery-attempt quotas from manual and agent company discovery; keep cache reuse, explicit refresh and basic request-rate/concurrency protection.
- [x] Replace discovery allowance counters with clear text: company discovery uses no Hunter credits; contact lookup may use credits.
- [x] Preserve separate paid contact lookup/verification limits and campaign execution budgets.
- [x] Regular mocked checks: all 100 returned companies survive live/saved mapping; tool schemas support 100 companies and 10 contacts while saved-lead/paid limits remain separate. 138 regular tests, frontend build and 26 render checks pass.
- [x] Database cache/import regression verification: all 31 isolated PostgreSQL tests pass. Historical discovery usage does not block new searches; 100-company cached/saved results and saving the last company are verified. No live provider calls.
- [ ] **Your browser review:** Check company suggestions, saving, cached reload and refresh. Older saved searches retain only the companies originally returned.

Commands: `npm test --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### EX06: Evidence-based company prioritization and contact budget (implemented core; status-source and user reviews pending)

- [x] Let the user set a maximum number of company contact lookups before starting research; show paid lookup exposure separately from free discovery. Validate the budget in backend code.
- [x] Support up to 10 contacts per domain across API validation, provider mapping, cache, UI and agent tools. This is a maximum, not a guarantee of available contacts; confirm current Hunter billing rules during implementation.
- [x] Do not repeat a domain lookup in the same run; reuse caches and exclude suppressed or previously contacted people from automatic import. One contact's unsubscribe does not opt out their entire company.
- [x] Give LeadFinder the selected ICP, up to 100 fresh company name/domain previews, previous lookup outcomes and the remaining company/contact budgets. Tool selections carry owned prospect IDs; request a short evidence/uncertainty reason and save it in agent activity. Backend rejects invented, stale and previously attempted company IDs.
- [x] Explicitly mark operating status unknown and prohibit model-memory closure/activity claims. Hunter name/domain results do not establish current status.
- [ ] Connect an appropriate current status-evidence source and enforce confirmed-closure exclusions; this feature is not claimed as implemented.
- [ ] Identify a supported source/tool for current company-status evidence before claiming closure detection works. No such verification is established by the existing Discover name/domain response; avoid relying on model memory or adding unapproved paid research.
- [x] Prompt rules: use only supplied evidence; compare industry, region and company size where known; do not invent fit facts, buying intent or active status; flag insufficient evidence for review; treat retrieved text as data, not instructions; stop when the lookup budget is exhausted.
- [x] Keep LLM prioritization separate from deterministic qualification scores. Save valid returned contacts automatically in campaigns; retain explicit import in the manual contact screen.
- [x] Mock 100 unknown-status companies, untrusted company text, fabricated/stale selections and repeated requests. Verify the company budget stops another tool selection; regular deterministic qualification tests cover mismatches.
- [x] All 31 database checks pass, including durable company-budget enforcement after service recreation, automatic imports, owner isolation and unchanged paid quotas. Rechecked the discovery/budget flows after final changes.
- [ ] Add confirmed-closed-source cases when a current company-status evidence integration is available. No live Hunter/Groq requests were made.
- [ ] **Your review:** Confirm ranking reasons, unknown-status handling, company lookup budget and up-to-10-contact UI before live testing.

The lookup budget is saved in existing JSON workflow state (1-5 companies, default 1); older checkpoints default to 1. Each domain can save up to 10 contacts. The existing full outreach run still selects at most 3 contacts; all imported contacts remain visible in Leads. Saved suitable leads are reused, and research can finish before spending the maximum. Cached lookups also count toward the run's company ceiling. Model calls remain bounded (maximum 16, with capacity reserved for drafts). The SQL migration `20261202000400_expand_contact_lookup_limit` raises the stored contact-request constraint from 3 to 10. Applied to both the isolated test database and the application database; no new dependency install.

Commands: `npm run db:migrate --prefix backend`; `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. Start screens in separate terminals: `npm run dev --prefix backend`; `npm run dev --prefix frontend`. Browser tests use provider credits only when you explicitly start live research. Reports/PPT remain unchanged until the user asks for a combined update.

### EX07: Contact allowance guidance and bounded research decisions

- [x] Diagnose the reported local run without provider requests: older runs hit the app contact cap; the latest failed during a model decision, whose original cause was not saved.
- [x] Document every contact/verification setting in `backend/.env.example`: shared monthly, shared daily, per-user daily, UTC resets, failed attempts, cache reads and backend restart. Obsolete Discover quota variables are ignored and can be removed. Actual `.env` values are not changed by the agent.
- [x] Inspect saved leads in backend code once; when companies already exist, offer only the contact lookup tool to the research LLM. Do not repeat discovery because company metadata is unknown.
- [x] Stop before additional model/provider requests when contact allowance is exhausted and no fresh owned cache exists. If a smaller contact cache exists, constrain the request to its saved size.
- [x] Preserve safe model rate-limit/timeout errors, distinguish invalid tool decisions, and save a readable failure summary. No automatic provider retry or retroactive retry of the user's failed run.
- [x] Backend compilation, all 141 regular tests and 3 focused PostgreSQL campaign/workflow checks pass. Providers are mocked; no failed live run was retried.
- [ ] **Your review:** Set intended contact caps in `backend/.env`, restart backend, refresh the screen and explicitly start a new search when ready. Raising app caps does not add Hunter credits. An existing failed run is not automatically retried.

Commands: `npm run dev --prefix backend` after stopping the existing backend with Ctrl+C; `npm test --prefix backend`; `npm run test:db --prefix backend`. No report/PPT changes.

### R06: Automatic manual-draft knowledge preparation and visible retrieval proof

- [x] Fix manual Generate draft to prepare the authenticated owner's selected business profile description/notes before capturing the source fingerprint and retrieving passages. Existing draft request retries remain idempotent.
- [x] Reuse the campaign brief/index service and local embedding provider; optional extra product documents are prepared without duplicate business-detail entry. Preparation happens only on explicit generation, not page reads.
- [x] Save an owner-scoped retrieval snapshot in draft grounding JSON: business profile and ICP references, product description, retrieval question, source/chunk IDs, exact retrieved text, versions, similarity and available embedding model metadata. Include snapshots on follow-up drafts and generation failures after retrieval; do not fabricate missing historical evidence.
- [x] Add Product context used on draft/follow-up cards. Identify cited versus uncited retrieved passages, label similarity as ranking rather than confidence, escape source text and preserve the existing stale-source warning.
- [x] Update `samplebusiness.md` to seven fictional profiles with distinct target countries: Pakistan, UAE, Singapore, UK, USA, Canada and Australia. Add four distinct products, explicit supported/unsupported capabilities, test questions and expected outcomes.
- [x] Backend compilation, frontend build, 9 focused grounding/outreach tests, 3 PostgreSQL manual/automatic outreach checks and 26 screen renders pass. New component checks verify visible product/chunk evidence and escaping. Mocked providers only.
- [ ] **Your browser review:** Open an approved lead, reload fit checks, select its current eligible qualification and generate a new draft. Expand Product context used and compare the business/profile, exact retrieved passages and cited claims with the sample. Try a product-specific reply and inspect its follow-up draft. Old held drafts are not automatically regenerated.

Commands: `npm run dev --prefix backend`; `npm run dev --prefix frontend` in separate terminals. Automated checks: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. No new install/migration and no report/PPT changes.

### E05: Refresh report and presentation for current agent/RAG behavior

- [x] Update the English report for free 100-company discovery, one-to-five-company lookup budgets, up-to-ten contacts per domain, all-imported versus three-selected contacts, sixteen model-call ceiling, app/provider allowance differences and current research failure handling.
- [x] Explain automatic business-brief preparation in both manual/automatic drafting, product versus ICP context, optional extra documents and owner-scoped visible retrieval snapshots for outreach/follow-ups. Include seven country-specific sample profiles as test inputs, not accuracy evidence.
- [x] Add dedicated presentation slides for discovery/contact budgets and Product context used; update speaker notes and Hunter primary references. Keep current-status verification pending and preserve historical live-demo/dataset results without treating them as a benchmark of the latest changes.
- [x] Rerun all 141 regular tests and all 32 isolated PostgreSQL tests with mocked providers. Refresh the verification ledger and regenerate editable DOCX/PPTX, PDF copies and presenter notes.
- [x] Validate ZIP/XML relationships and Office-library reopening; render all 20 report pages and 22 slides with Windows.Data.Pdf. Inspect contact sheets/new slides and verify zero slide overflow with Windows and portable fallback fonts.
- [ ] **Your review:** Open the updated DOCX/PPTX in Word/PowerPoint, inspect the new policy/context slides and compare the report against your website test. Browser/human-quality and company-status source checkpoints remain pending.

Files: `docs/PROJECT_REPORT.md`; `docs/deliverables/SalesGenie-Project-Report.docx`; `docs/deliverables/SalesGenie-Project-Report.pdf`; `docs/deliverables/SalesGenie-Presentation.pptx`; `docs/deliverables/SalesGenie-Presentation.pdf`; `docs/deliverables/PRESENTER_NOTES.md`; `docs/deliverables/verification.json`.

Commands: `python scripts/generate-deliverables.py`; `python scripts/validate-deliverables.py`. Windows PDF rendering: `powershell -NoProfile -File scripts/render-pdf.ps1 -PdfPath docs/deliverables/SalesGenie-Project-Report.pdf -OutputDirectory docs/deliverables/report-pages`; repeat with `SalesGenie-Presentation.pdf` and `presentation-pages`, then `python scripts/review-documents.py`.

### RX01: Automatic clear reply intent and product-question follow-up

- [x] Add product_question independently of buying interest. Preserve deterministic opt-outs; accept model classification only with valid exact evidence and clear certainty. Contradictory/uncertain or unavailable model decisions remain pending human intent review.
- [x] Record automatic intent resolution explicitly as model activity, not human draft approval. Count campaign classification attempts against its model allowance; duplicate reply submissions do not repeat model calls.
- [x] Generate a source-grounded manual product follow-up automatically from the original approved draft's owned profile/qualification, or hand campaign replies to the graph. New replies and opt-outs invalidate obsolete follow-ups. Every message still needs draft approval.
- [x] Show response classification evidence, pending intent reviews and links to prepared follow-up drafts; add an explicit idempotent preparation action when no manual product follow-up was recorded.
- [x] Apply `20261203000100_product_question_reply` to test/application databases; complete regression checks. All 143 regular / 32 PostgreSQL tests pass with mocked providers, including manual and full-campaign product-question follow-ups, retained draft approval, suppression and idempotency.
- [ ] **Your browser review:** Save a NEW clear product question after simulated contact, check product_question and its pending-review draft/context proof without selecting an intent yourself. Try a mixed/uncertain reply and unsubscribe separately. Previously saved replies are not silently reclassified or retried.

Commands: `npm run db:migrate --prefix backend`; `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. Restart apps with `npm run dev --prefix backend` and `npm run dev --prefix frontend` in separate terminals if needed. No live provider requests by the agent.

### BULK01: Save all discovered companies

- [x] Add owner-scoped bulk save from one saved search, skip existing domains and reject injected body/owner/company data. No new Hunter request or contact import.
- [x] Add Save all companies with busy/disabled states, saved counts and immediate row updates; retain individual save.
- [x] Verify 100-company saving, repeat requests, ownership and unchanged provider-call count in PostgreSQL. Give refreshed test results distinct timestamps so latest-result assertions do not depend on random UUID ordering.
- [ ] **Your browser review:** Open existing discovery results, click Save all companies, check Saved companies and reload. Existing rows must remain duplicate-free; contacts are still separate.

Commands: `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### NAV01: Overview card destinations and actual review queues

- [x] Link Qualified leads, Simulated contacts, Leads with replies and Open opportunities to matching owner-scoped lead filters. Share the qualified SQL policy between overview counts and list results, including stale evidence and opt-out checks.
- [x] Link Active workflows to queued/running runs only; keep the creation form on the ordinary Campaigns screen.
- [x] Add a dedicated Draft reviews page/API for pending, held and failed drafts. Fit/reply cards open their existing pending queues. Preserve ownership, pagination, review permissions and source evidence.
- [x] Frontend rendering verifies every overview destination, qualified/active filter headings and the new queue; 14 screens in both themes render without API calls.
- [x] Verify each count/list pair, stale qualification behavior, owner isolation and draft/active filters in PostgreSQL. Backend compilation, frontend production build and 28 render checks pass.
- [ ] **Your browser review:** Click all six Workspace totals cards and all three Needs your review cards; check headings, filtered records, empty states and return-to-all links.

Commands: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### RX02: Interrupted follow-up recovery and product-specific testing

- [x] Show the exact saved ResponseAgent draft inline under its incoming reply instead of scrolling to the generic introduction form. Refresh pending draft status automatically with read-only requests.
- [x] Add visible reload feedback; preserve successful draft reads when fit-check loading fails. Distinguish an interrupted generation after two minutes from active work; bound product retrieval to 45 seconds separately from the model timeout.
- [x] Add explicit retry for the latest owned manual failed/held/interrupted product follow-up. Repeated retry clicks reuse the same child draft; reject active/approved drafts and prevent abandoned attempts overwriting completed states. Retain current-fit, newest-reply, opt-out and human approval gates. Reload never calls providers.
- [x] Put Customer test reply, Expected classification, Expected response draft and Pricing test outcome directly beneath each of the seven product profiles in `samplebusiness.md`. Do not invent prices absent from product sources.
- [x] Backend compilation, 10 focused regular tests, 3 PostgreSQL manual/campaign/outreach checks, frontend build and 28 renders pass with mocked providers. Read-only application-data inspection confirms the reported stuck record is interrupted, has zero recorded model calls and is eligible for explicit retry.
- [ ] **Your browser review:** Reload the lead, expand View ResponseAgent follow-up draft, then explicitly click Retry ResponseAgent follow-up on the interrupted card. Inspect the new draft or held reason and its Product context used. Test a supported feature question from the same profile; pricing remains unconfirmed unless you supply confirmed pricing in Notes. Every usable draft needs approval.

Commands: `npm run dev --prefix backend`; `npm run dev --prefix frontend` in separate terminals. Checks: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. No install or migration required; no live provider calls made by the agent.

### RV01: Review lead fit directly inside lead details

- [x] Reuse the same reason-required fit decision form on pending qualification cards and the review queue. After a decision, reload the qualification and outreach eligibility in place. Already resolved cards do not offer duplicate approval; stale approvals remain blocked.
- [x] Frontend build and render assertions cover inline approve/reject controls and their absence for resolved assessments. The existing owner-scoped review endpoint remains the authority; approving fit does not approve a draft or send contact.
- [ ] **Your browser review:** Open a lead with a pending fit review, enter a reason and approve/reject from its Lead qualification card. Check the saved gate and refreshed outreach eligibility without visiting the queue. A card already showing Fit gate clear needs no further fit approval.

Commands: `npm run dev --prefix backend`; `npm run dev --prefix frontend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`.

### RX03: Clear answer/hand-off states and human-written follow-up

- [x] Improve the follow-up prompt to select short question-relevant excerpts, respect explicit feature limitations and hand off when a price/answer is unsupported. Preserve exact-source validation; do not answer pricing questions with unrelated features.
- [x] Show Your reply draft is ready for pending replies and Your reply is needed for held/failed replies, including older saved drafts. Provide an in-place human reply form with a correction reason instead of offering approval of an unsupported AI answer.
- [x] Save the owner's reply as human_authored, preserving previous grounding and retrieval evidence without claiming it verifies the human's words. Saving is idempotent, calls no model and requires a separate approval before simulated contact. Keep owner, latest reply/draft, current qualification/source and opt-out checks; campaigns keep the same draft reference and resume after approval.
- [x] Backend compilation, 11 focused regular tests, manual/campaign/outreach PostgreSQL checks and frontend build/28 renders pass with mocked providers. Database checks cover owner injection, repeated saves, human attribution, approval separation, campaign completion and opt-out blocking.
- [ ] **Your browser review:** Ask a question missing from product sources, write your own reply in the handoff form and save it. Confirm human attribution, approve separately and simulate contact. For a supported feature question, inspect the ready draft and approve it normally. No real message delivery exists.

Commands: `npm run dev --prefix backend`; `npm run dev --prefix frontend`. Checks: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. No install/migration or live provider request required.

### R07: Prepared knowledge and answerable replies for all sample products

- [x] Add ready-to-copy source name, version, source location and short fictional feature/pricing facts directly under all seven product profiles in `samplebusiness.md`. Revise old unconfirmed-pricing Notes to avoid conflicts.
- [x] Pair each source with a feature reply, pricing reply and expected sourced response. Explain Save source, View passages, Prepare for search and the difference between retrieval and generation. Keep demo prices explicitly fictional and currencies/billing units specific.
- [x] Check all 14 feature/pricing examples against their actual source text using the grounding/parser path with a mocked model. These checks establish extractable supported examples, not a live retrieval/model benchmark. Product knowledge screen now explains its optional extra-facts role and preparation steps.
- [x] Reorganize every sample in this order: ResponseAgent testing with a feature question answerable from the existing Business description; Retrieval testing with a question, maximum passages and expected business-brief content; optional Extra source information with pricing fields. Extra source entry is not a prerequisite for the first two tests. Check all seven section orders and retain existing source content/version values.
- [ ] **Your browser review:** First use the feature reply under ResponseAgent testing without adding a source. Then run the Retrieval testing question against the existing prepared business brief. Optionally add/prepare the matching pricing source afterwards and test pricing; update old contradictory pricing Notes only for this optional source test. Existing database profiles/sources were not changed by these documentation edits.

Commands: `npm run dev --prefix backend`; `npm run dev --prefix frontend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. No dependency/migration command; adding/preparing sample sources is a browser task for you.

### E06: Current-code dataset re-evaluation and agent/report presentation refresh

- [x] Check the original CSV SHA-256, preserve the prior public result under `docs/evaluation/history/` and rerun the same frozen 20-row/10+10 split with unchanged provisional labels. Results unchanged: 5 narrow matches, 15 exclusions, 5 review abstentions and 0 automatic approvals. Keep all CSV contacts outside CRM.
- [x] Record an anonymized seven-stage offline walkthrough: PipelineDesk business input, saved Groq ICP revalidation, CSV matching/qualification, controlled sourced outreach, supported response, unsupported-answer handoff and CRM rule cases. Explicitly mark injected passages and four mocked model calls; no new live provider calls or CRM writes.
- [x] Rerun current backend compilation, all 145 regular tests, all 32 real isolated PostgreSQL tests, frontend build and 28 render checks. Current handoff, manual writing, approval, graph continuation, ownership and opt-out checks pass.
- [x] Update report agent responsibilities and current UI behavior. Add step-by-step inputs/actions/observed outcomes, full ICP target excerpt, rendered draft example, worked lead cases, six-row score and confusion tables, metric locations and explicit verdicts. Separate dataset scores, current controlled checks and the saved 2 December real-API demonstration; do not claim independent human quality or whole-agent accuracy.
- [x] Preserve the approved navy/white PPT style; add business/ICP/example/score/verdict slides, supported reply example, current human handoff, separate live API workflow and measurement scope. Regenerate English DOCX/PDF report and PPTX/PDF with speaker notes: 27 report PDF pages, 31 slides, 14 report tables.
- [x] Office packages reopen and validate; no detected slide overflow with Windows and portable fonts. Final PDF page rendering and visual acceptance are recorded in deliverable validation files.
- [ ] **Your review:** Open DOCX/PPTX in Word/PowerPoint. Review report Chapter 5 and PPT slides 17-27: dataset and live tracks must remain separate; confirm the worked inputs, test outcomes and score interpretation. Independent reference confirmation, human draft ratings and newer live-provider/browser acceptance remain pending.

Commands (repository root): `node --experimental-strip-types scripts/record-real-evaluation.mjs`; `node --experimental-strip-types scripts/record-current-evaluation.mjs`; `python scripts/update-evaluation-docs.py`; `python scripts/generate-deliverables.py`; `python scripts/validate-deliverables.py`. Tests: `npm test --prefix backend`; `npm run test:db --prefix backend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. Rendering: `powershell -NoProfile -File scripts/render-pdf.ps1 -PdfPath docs/deliverables/SalesGenie-Project-Report.pdf -OutputDirectory docs/deliverables/report-pages`; repeat for `SalesGenie-Presentation.pdf` / `presentation-pages`, then `python scripts/review-documents.py`. Dataset scripts require the existing ignored private inputs; public document generation uses public recorded evidence only.

### UI08: Campaign company-budget dropdown

- [x] Keep the 1-5 company-lookup budget selectable while Hunter research is off; disable it only while submitting. Explain that the budget applies after explicit research opt-in and selecting it never starts a provider request. Retain the independent research checkbox and backend limits.
- [x] Frontend rendering checks verify all five options, an enabled select with research off, and its explanatory text. All 28 render checks pass; production build checked.
- [ ] **Your browser review:** Reload Campaigns, select a budget from 1 to 5 with Hunter research off, then enable research only if desired before starting a new campaign. The choice does not modify an existing run's saved ceiling. No live test was made by the agent.

Commands: `npm run dev --prefix frontend`; `npm run build --prefix frontend`; `npm run test:ui --prefix frontend`. No backend install or migration required.

## Definition of done for every task

- [ ] Its listed checkboxes and acceptance check are satisfied.
- [ ] For a UI task, record start commands and **Your browser test**, and leave user verification pending until confirmed. Reviews are currently deferred by the user.
- [ ] Relevant tests and type/build checks pass; keep the result in `progress.md` to one short line.
- [ ] Documentation and task status match the code that exists.
- [ ] Keep Git commits/pushes manual unless the user explicitly asks the agent to perform them; provide commands when requested. The user created a WIP checkpoint during Phase 9.
- [ ] Record blocked dependencies and pending reviews accurately. Per the latest user instruction, stop after a blocked required command and wait for the user's result.
