# SalesGenie AI — Architecture

The implemented application is a conventional React/Express/PostgreSQL web app with agent services and a persistent LangGraph workflow. Application lead discovery uses Hunter APIs; the supplied CSV belongs exclusively to offline evaluation. All automated provider checks use mocks.

## Runtime and technology

| Component | Implementation |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, React Router, Tailwind 4, Onest and optional homepage Lenis motion. |
| API | Express 5, TypeScript, session cookies, origin checks, input validation and safe JSON errors. |
| Database | PostgreSQL 17 with pgvector 0.8.2 in Docker Compose; Prisma 7 PostgreSQL adapter. |
| Model | Backend-only LangChain ChatGroq behind injectable TextModel; configured model name is not hardcoded. |
| Embeddings | Transformers.js 3.8.1; pinned q8 Xenova/all-MiniLM-L6-v2, normalized 384-dimensional vectors, local runtime cache. |
| Workflow | LangGraph StateGraph, PostgreSQL checkpointer, leased backend worker and owned run/history APIs. |
| Tests | Node tests, isolated PostgreSQL integration, mocked Hunter/Groq/embeddings, React server rendering and production build. |

```mermaid
flowchart TD
    Browser[React interface] --> API[Express: session and origin boundary]
    API --> Controllers[Controllers and validators]
    Controllers --> Services[Owned business services]
    Services --> Prisma[Prisma / PostgreSQL CRM]
    Services --> Worker[Queued run / leased worker]
    Worker --> Graph[LangGraph agents and review routing]
    Graph --> Checkpoints[PostgreSQL checkpoints]
    Graph --> Tools[Validated LangChain tools]
    Tools --> Hunter[Hunter adapters]
    Graph --> Groq[Groq model adapter]
    Services --> Retrieval[Knowledge retrieval]
    Retrieval --> MiniLM[Local MiniLM]
    Retrieval --> Vectors[pgvector passages]
    CSV[Reserved CSV] --> Evaluation[Offline evaluation only]
```

## Express layout

Routes register paths, methods, middleware and controller handlers. Controllers read HTTP input, invoke services and format responses. Services own Prisma queries and reusable business logic. Input validation stays in `backend/src/validators/`; HTTP helpers stay in `utils/`. `app.ts` wires middleware/routes, `server.ts` starts the API and workflow worker, and `database.ts` owns the Prisma client. Models stay in `backend/prisma/schema.prisma` and versioned migrations.

## Agent responsibilities

| Responsibility | Behavior and boundary |
| --- | --- |
| BusinessProfileAgent | ICP service generates a validated proposal from business facts; user selects a stored version. The graph consumes the selected ICP rather than silently regenerating it. |
| LeadFinderAgent | Loads saved owned leads; optional research node selects bounded company/contact/verification tools. Reviewed imports remain explicit. |
| QualifierAgent | Compares stored facts to ICP, applies deterministic scoring/matching and routes uncertainty to review. Optional model evidence cannot overwrite rule scores. |
| OutreachAgent | Retrieves current prepared product sources, validates structured claim/citation output and pauses every draft for review. |
| ResponseAgent | Reads explicitly saved simulated replies, gives unsubscribe priority and routes ambiguity/follow-up to review. |
| CRMUpdateAgent | Applies transactional, owner-scoped stage, opportunity, suppression and activity updates with idempotency. |

These are specialized graph/service responsibilities, not separate trained models. Internal LangChain tools do not require an MCP server. Tavily is not implemented; Hunter is the lead-provider integration.

The tool registry includes `findLeads`, `scoreLead`, `retrieveKnowledge`, `saveCrmActivity`, `searchCompanies`, `findBusinessContacts` and `verifyBusinessEmail`. Inputs, outputs and audit summaries are bounded; external research requires explicit run permission. Per-run state ceilings are 3 leads, 30 steps, 6 model calls and 10 tool calls. Daily/monthly provider attempt counters are separate from the actual provider credit balance.

## Shared state and data flow

1. A registered user saves one or more product/business profiles and generates/selects an ICP version.
2. A workflow records server-derived owner identity, profile/ICP references and explicit research/draft options.
3. The worker claims a lease and invokes LangGraph. Saved leads are loaded, or bounded optional research produces evidence for review.
4. Qualification reads owned current facts, computes fit and persists a fingerprinted snapshot. Changed inputs invalidate prior decisions.
5. Uncertainty pauses at a review checkpoint. Resume requires a saved applicable decision and the expected run version.
6. Optional draft preparation retrieves current indexed product passages, generates structured content and validates claim support.
7. Draft approval is separate from fit approval. Approved current drafts can record simulated contact; no delivery integration is enabled.
8. The user submits a simulated reply, ambiguity is reviewed and CRM outcomes are persisted once per logical action.
9. Timeline and dashboard read owned stored records; simulation labels remain visible.

Checkpoints contain compact IDs, stage, bounded scores, usage and safe error codes, not whole documents, credentials or provider payloads. Durable state and audit reservations prevent blind replay of side effects. Failed/interrupted generation is held rather than automatically spending another model request. Graph resume cannot supply arbitrary review results.

## Relational and vector design

| Group | Records |
| --- | --- |
| Access | users, sessions with digested tokens and expiry. |
| Business | business_profiles and versioned icps, with one selected ICP per profile. |
| Research | company/contact search evidence, reviewed prospects, app usage reservations and email verification cache. |
| CRM fit | companies, owned leads, qualifications and fit review_items. |
| Knowledge | knowledge_documents, source-preserving chunks and model/revision-specific 384-dimensional embeddings. |
| Orchestration | workflow_runs, workflow events/audit and checkpointer-managed records. |
| Engagement | outreach_drafts, activities, lead_responses, follow_up_reviews, suppressions and simulated opportunities. |

Lead email/provider keys are unique within an owner. Missing facts remain nullable. A company can be referenced by owned contacts; company visibility and saved-result/cache operations are scoped through owned records. Keys never come from request-supplied owner IDs.

Product text is chunked with 1,000-character windows and 150-character overlap, retaining exact source offsets. Embedding identity includes model, revision and preparation properties. Retrieval filters owner, profile, current source version and embedding model. Parameterized pgvector queries rank passages; unsupported draft claims are held. Vectors and relational CRM tables live in the same PostgreSQL service.

## Frontend design and local setup

`/` is the public homepage. `/login` and `/register` are public; `/dashboard` and CRM routes are protected. The shared CrmPage supplies navigation/account/theme controls. ThemeProvider stores only appearance locally; sessions remain HttpOnly cookies. The public homepage can render while the session API is unavailable. Motion cleans up on unmount and respects reduced motion. The approved design guide is preserved in `docs/DESIGN_GUIDE.md`; temporary HTML previews were removed after implementation.

Docker runs the development database at 127.0.0.1:5433 and the isolated test service at 127.0.0.1:5434. Express runs at port 3000 and Vite at 5173. Vite proxies API requests so cookies and origin validation use the frontend origin. `db:migrate` applies versioned migrations; `workflows:setup` prepares checkpoint storage. The test runner validates the dedicated database name/user/URL before writes and applies migrations twice to check repeatability.

## Automatic campaign coordination

The primary **Find leads** action is available directly on the selected ICP and Leads page. It creates an automatic fit-only run with `includeHunterContact: true` and a three-lead batch: up to two eligible saved leads and one Hunter contact. This policy reserves the Hunter slot even when sufficient saved leads exist. The model receives that goal; server tools cap company results and contact lookup limits at one, permit at most one company search and one contact lookup, and omit email-verification tools in this mode. Cached evidence can avoid live calls; missing results and duplicates can leave a partial batch. Older/advanced campaigns retain the saved-first policy below.

The frontend polls saved workflow state, resolves contact references through the owner-scoped Leads API and renders actual contact rows, including automatically saved records that later need fit review. The main Leads list refreshes while visible. Search IDs are remembered per authenticated user/profile/ICP in browser session storage; opening/restoring a page never starts a provider request. Optional manual research controls remain collapsed.

`DELETE /api/leads/:leadId` runs through the normal routes/controllers/services layout. The service atomically deletes by lead ID and authenticated owner. Foreign keys remove related CRM children; owner-level suppression hashes remain. Confirmation is handled in the browser. Deleting a CRM lead does not erase provider search snapshots or add a new suppression rule, so an explicitly requested later search can rediscover it.

The campaign form defaults to automatic mode with a one-lead goal (maximum three). External research and draft preparation are explicit launch permissions. Older runs and the optional step-by-step mode retain manual research review.

1. LeadFinderAgent ranks up to 200 owned new leads against the selected ICP, freshness, suppression and contact history. Complete suitable saved evidence can satisfy the goal without a model/Hunter call. Otherwise the research model sees bounded ICP/fact summaries, previous outcomes, available companies and allowances, and selects a validated tool or finishes.
2. Campaign tool services save only companies/contacts returned by owned stored provider evidence. Records carry `savedBy: agent` and new leads carry `campaignRunId`. Owner locks, unique email constraints and a stored run goal bound imports. Search filters are never copied into missing contact facts.
3. QualifierAgent applies the explainable fit policy automatically. Missing facts remain unknown and can require a saved human fit decision. The worker checks paused automatic campaigns every five seconds and queues eligible runs after saved decisions; this creates no approval.
4. OutreachAgent prepares a versioned business-profile brief from the user's description/notes, indexes current profile sources locally and retrieves passages before drafting. Additional product documents remain supported. Supported drafts still require saved user approval before simulated contact.

Draft retrieval queries include a bounded copy of the owned profile's business description plus recipient industry/role or the saved reply. Recipient-only queries can miss relevant product passages even when the brief is indexed. No retrieval threshold is lowered to force a match; missing or unsupported evidence still holds the draft.
5. ResponseAgent interprets saved replies; ambiguous replies require review. For eligible interested/follow-up replies, it retrieves passages using the reply question and produces a separate grounded response draft linked by `OutreachDraft.responseId`. A newer reply, opt-out, changed facts or changed sources blocks stale use.
6. CRMUpdateAgent records validated stages, activities and simulated opportunities idempotently. LangGraph pauses for follow-up draft review, records one approved follow-up batch, then completes. This prototype does not run an unlimited conversation or send real messages.

`WorkflowRun.autonomous` and `targetLeadCount` are stored policy. The worker resumes from PostgreSQL checkpoints and durable tool/model reservations; it never repeats a completed external call merely because the process restarted. Exhausted lookup allowance completes research with saved evidence and an explicit activity summary. A provider authentication/outage failure stops the run with a safe error.

Tests: `backend/test/database/campaign.test.ts`, `backend/test/campaign-candidates.test.ts`, `backend/test/campaign-policy.test.ts`, and graph/outreach regressions. Browser and live-provider acceptance remain separate checkpoints in `TASKS.md`.

## Evaluation, security and delivery

`backend/evaluation/` has no CRM import path. Synthetic metrics and private independently labeled CSV evaluation are separate. Real dataset permission, labels, human draft scores and browser/live reviews remain pending. `demo:seed` targets an already registered account and creates only deterministic fictional fixtures without resetting progress.

API responses use no-store and anti-sniffing/frame headers. Ownership, session expiry, hostile origins, safe errors, stale decisions, review gates, duplicate prevention and opt-outs have automated checks. See `docs/SECURITY.md` for explicit production limits, `docs/EVALUATION.md` for methods, `docs/DEMO.md` for rehearsal and `docs/deliverables/verification.json` for observed results. The selected delivery is a local demonstration; no public deployment or real outbound messaging is claimed.
