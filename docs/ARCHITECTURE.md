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

## Evaluation, security and delivery

`backend/evaluation/` has no CRM import path. Synthetic metrics and private independently labeled CSV evaluation are separate. Real dataset permission, labels, human draft scores and browser/live reviews remain pending. `demo:seed` targets an already registered account and creates only deterministic fictional fixtures without resetting progress.

API responses use no-store and anti-sniffing/frame headers. Ownership, session expiry, hostile origins, safe errors, stale decisions, review gates, duplicate prevention and opt-outs have automated checks. See `docs/SECURITY.md` for explicit production limits, `docs/EVALUATION.md` for methods, `docs/DEMO.md` for rehearsal and `docs/deliverables/verification.json` for observed results. The selected delivery is a local demonstration; no public deployment or real outbound messaging is claimed.
