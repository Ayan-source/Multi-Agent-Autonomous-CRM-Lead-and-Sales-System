# SalesGenie AI

A university project for a multi-agent B2B sales workflow. The repository has an **Express + TypeScript API** in `backend/` and a **React + TypeScript + Tailwind frontend** in `frontend/`, with PostgreSQL/Prisma. LangChain/Groq supports structured generation and bounded tools; LangGraph coordinates durable workflows with review checkpoints.

The application includes a public homepage, registration/login, business profiles and selected ICPs, Hunter company/contact discovery, verification, qualification/review, local semantic product search, workflows, grounded draft approval, simulated contacts/replies, opt-out suppression, lead timelines and a real summary dashboard. Studio Light/Dark themes are implemented. Real sending is outside scope. Model setup uses `npm run embeddings:prepare --prefix backend` to download/repair pinned MiniLM assets and `npm run embeddings:check --prefix backend` for an offline check. Runtime indexing uses cached weights and does not upload product text to Hugging Face. The model is already prepared in this workspace. Pending browser/live reviews remain in [TASKS.md](docs/TASKS.md).

## Requirements

- Node.js 22.12 or newer
- npm

## Install and run

Install each app from the project root. For `npm install`, enter each app folder first so npm reads that folder's manifest ([npm install](https://docs.npmjs.com/cli/install/)).

```powershell
Push-Location .\backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
Pop-Location

Push-Location .\frontend
npm install
Pop-Location
```

Run the backend and frontend in separate terminals:

```powershell
npm run dev --prefix backend
```

```powershell
npm run dev --prefix frontend
```

Open the frontend URL printed in its terminal (normally <http://127.0.0.1:5173>). `/` is the public homepage; `/dashboard` is the protected workspace. The API health check is <http://127.0.0.1:3000/health>. `.env` contains local backend settings and is ignored by Git; commit only `backend/.env.example` with placeholders.

## Start the local database

Start Docker Desktop in Linux container mode. From the project root, run:

```powershell
docker compose up -d --wait db
docker compose ps db
docker compose logs --tail 50 db
docker compose stop db
```

The container runs PostgreSQL on port 5432 and publishes it on `127.0.0.1:5433` so it can run alongside a local PostgreSQL installation. Set `POSTGRES_PORT` if you need a different host port. Set `POSTGRES_PASSWORD` before the first start if you want to change the local development password. `docker compose stop db` preserves the data volume.

In pgAdmin, choose **Register → Server**. Name it **SalesGenie Docker**, then enter these settings on the **Connection** tab:

| Field | Value |
| --- | --- |
| Host name/address | `127.0.0.1` |
| Port | `5433` |
| Maintenance database | `salesgenie` |
| Username | `salesgenie` |
| Password | `salesgenie_dev` |

Expand **Databases → salesgenie → Schemas → public → Tables**. CRM tables appear after migrations. The image contains PostgreSQL and the pgvector extension. An upcoming migration will enable pgvector in the same database.

For key troubleshooting, run `npm run hunter:account --prefix backend`. It checks account authentication without displaying account identity or the API key, and changes no app search counters. Restart the backend after editing environment settings.

## Check the code

Company research is available inside a saved profile after selecting an ICP. **Find companies** reuses matching fresh results or performs a bounded live request; **Refresh from Hunter** explicitly requests new data. Review a suggestion and choose **Save company**, then open `/companies` to revisit reviewed companies. These are company records, not imported contacts.

Search results are cached for 24 hours (one hour for empty results). Page reloads and saved-result reads never invoke Hunter. The app's shared search-attempt caps default to 20/month, 5/day, and 3/day per user. They are separate from Hunter's actual account balance; settings are documented in `backend/.env.example`. Automated tests use fake providers and do not consume Hunter allowance.

For the EX01 manual Hunter check, put `HUNTER_API_KEY` and `HUNTER_CHECK_PROFILE_ID` in `backend/.env`. Copy the profile UUID from a saved profile URL and select an ICP on that profile first.

```powershell
npm run db:migrate --prefix backend
npm run hunter:check --prefix backend
```

This makes one real company-discovery request with limit 1 and stores evidence in `company_searches`; it does not import CRM leads. Hunter account access and limits still need live verification. Automated checks use fixed responses and require no API key. The company-search screen is the next task, EX02.

Apply the prepared migrations with PostgreSQL running:

```powershell
npm run db:migrate --prefix backend
```

Open <http://127.0.0.1:5173/register> to create an account, then sign in. A new account starts with its own empty lead list. `auth:seed` is an optional development shortcut. Passwords must contain 12-128 characters. Signup, login, and logout use the configured `APP_ORIGIN`.

The ownership migration preserves older unowned demo leads but hides them from user-facing APIs. New manual leads belong to the signed-in user. Each user can save the same contact independently; duplicates within their own CRM are rejected.

The backend uses Prisma for database access. `npm install` generates its client, and the build regenerates it after schema changes. Keep `DATABASE_URL` in `backend/.env` aligned with your Docker port and password. The example URL uses the local development defaults.

```powershell
npm run db:validate --prefix backend
npm run db:check --prefix backend
```

The connection check executes a read-only query and reports success or a configuration/connection error. D04 defines the leads table and its migration. With Docker PostgreSQL running:

```powershell
npm run db:migrate --prefix backend
npm run db:status --prefix backend
Get-Content .\backend\prisma\checks\leads.sql | docker compose exec -T db psql -U salesgenie -d salesgenie -v ON_ERROR_STOP=1
```

The SQL check verifies company/contact relationships, missing contact fields, duplicate rejection, and normalized email storage, then rolls back its records. Refresh pgAdmin's table list to see `companies` and `leads`. Records store their provider, optional provider key, available evidence, and retrieval time.

```powershell
npm run check --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
```

`backend/src/server.ts` starts Express, and `backend/src/app.ts` mounts the routers and middleware. Backend code follows `routes/` → `controllers/` → `services/`: routes define URLs, controllers handle HTTP requests/responses, and services contain database queries and business logic. `middleware/` handles sessions, origin checks, rate limits, and errors; `validators/` validates input. Prisma models live in `backend/prisma/schema.prisma`. The Hunter integration fetches application companies and contacts through its API; email verification is explicit and cached. `backend/evaluation/lead-mapping.ts` maps CSV rows for the separate evaluation workflow. `frontend/src/` contains the React interface.

The supplied contact CSV is reserved for evaluation and ignored by Git. Confirm permitted use before evaluation. Development and automated tests use synthetic API-shaped fixtures, and the live demo fetches records through Hunter. Evaluation records stay outside the application CRM.

The Hunter Domain Search response mapper is in `backend/src/integrations/hunter-mapping.ts`. It validates provider data, normalizes email, preserves missing fields, and returns rejected contact indexes with safe field errors. Company discovery, contact lookup/import, and explicit email verification are connected through separate routes/controllers/services. With an existing selected ICP, use **Find companies -> Save company -> Saved companies -> Review contacts -> Import reviewed contact -> Open lead -> Verify email**. Each provider lookup requires an explicit action; opening pages only reads saved data. Fresh results are cached and failed live attempts count toward configurable app limits, which are separate from Hunter's balance. Contact/verification live browser review is pending; automated tests use mocked providers. See EX02-EX04 in `docs/TASKS.md` for start commands and the review checklist.

Preview the synthetic seed without database writes:

```powershell
npm run db:seed:preview --prefix backend
```

After starting PostgreSQL and applying migrations, use `npm run db:seed --prefix backend`. This creates two companies and three contacts on reserved `.test` domains, labeled with `provider = synthetic`. Reruns skip existing records. Writes run in a transaction, and the summary reports inserted, skipped, and rejected contacts.

See [product requirements](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [implementation checklist](docs/TASKS.md), and [progress log](progress.md).

## Database integration checks

Set `TEST_DATABASE_URL` in `backend/.env` using the example value, then run:

```powershell
docker compose --profile test up -d --wait db-test
npm run test:db --prefix backend
docker compose stop db-test
```

The test service has its own `salesgenie_test` database and user on `127.0.0.1:5434`. Its temporary storage is cleared when the container stops. The runner validates the test URL and database identity, applies migrations twice, and runs checks for seed reruns, duplicate rejection, transaction rollback, and fixture cleanup. The integration suite is separate from the checks run by `npm test`.

## Demo, evaluation and project deliverables

Follow [docs/DEMO.md](docs/DEMO.md) for account setup, synthetic owner-scoped demo data, fit-only runs, model-enabled review and opt-out rehearsal. The demo seed requires `DEMO_OWNER_EMAIL` for an already registered user; it preserves previous progress and does not call external providers.

```powershell
npm run demo:seed:preview --prefix backend
# Set DEMO_OWNER_EMAIL in backend/.env before the actual seed:
npm run demo:seed --prefix backend
npm run eval:leads --prefix backend
```

The evaluation default is a 12-case synthetic harness, not a real-data quality result. Permitted CSV use, independent labels, held-out comparison and human draft ratings remain pending; see [docs/EVALUATION.md](docs/EVALUATION.md). Private evaluation files stay under the ignored `backend/evaluation/private/` directory.

The [implementation report](docs/PROJECT_REPORT.md), [deliverables plan](docs/DELIVERABLES.md), editable Word report and 20-slide PowerPoint live under `docs/`. Sources and regeneration instructions are in [docs/deliverables/README.md](docs/deliverables/README.md).

```powershell
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
Start-Process ".\docs\deliverables\SalesGenie-Project-Report.docx"
Start-Process ".\docs\deliverables\SalesGenie-Presentation.pptx"
```

Install `requirements-documents.txt` before generation. DOCX/PPTX reopening and actual Windows PDF rendering checks passed; desktop Office opening and browser acceptance still need your review. Generation makes no provider requests. The observed check ledger is `docs/deliverables/verification.json`; the GitHub workflow's hosted result remains pending after push.

## Automatic agent campaigns

For lead finding alone, open **Leads**, choose a business with a selected ICP, and click **Find leads**. The agent combines up to two suitable saved leads with one Hunter contact and saves/displays the results automatically. The small default permits at most one company search and one contact lookup; cache hits avoid live calls. You can also start this action from the business profile. Manual research/import controls are optional.

**Delete lead** is available on list rows and details, with confirmation. Existing opt-outs survive deletion.

Open **Campaigns** or **Start agent campaign** on a saved business profile. Select its approved ICP, choose a lead goal (1–3) and explicitly enable Hunter research and/or draft preparation. Automatic mode assesses saved leads first, saves returned Hunter contacts when needed, qualifies evidence, prepares business-profile knowledge and produces sourced drafts. After you save fit/draft/reply decisions, the worker continues the campaign. Eligible replies produce a separate sourced follow-up draft for approval. All contact remains simulated.

The changes include two migrations; apply them before starting the updated API:

```powershell
npm run db:migrate --prefix backend
npm run db:generate --prefix backend
```

No new dependencies are needed. Manual lead entry and step-by-step research review remain available. See [autonomy plan](docs/AUTONOMY_PLAN.md), [review instructions](docs/DEMO.md) and [task checklist](docs/TASKS.md). Browser/live-provider acceptance remains pending; automated tests use mock providers.

## Theme and verification

The approved Studio design is implemented in React. `frontend/src/index.css` defines semantic `--sg-*` colors with `light-dark()` and Tailwind 4 theme mappings. Change the tokens there to adjust the palette; layout classes cover the landing page, auth and shared workspace. `Theme.tsx` persists appearance, `lib/motion.ts` owns entrance timing/cleanup, and `public/fonts/` serves Onest locally with its license. The original guide is preserved in `docs/DESIGN_GUIDE.md`; temporary design previews were removed.

```powershell
npm run build --prefix frontend
npm run test:ui --prefix frontend
```

UI checks server-render 13 screens in Light and Dark and verify compiled theme/font assets. They do not emulate browser interactions. Review keyboard/mobile layouts and actual login-to-workflow behavior using the checkpoints in [docs/TASKS.md](docs/TASKS.md). See [docs/SECURITY.md](docs/SECURITY.md) for local-demo limits and the work required before public hosting.
