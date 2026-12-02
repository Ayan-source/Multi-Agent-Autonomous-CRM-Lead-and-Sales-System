# SalesGenie AI

Multi-Agent Autonomous CRM Lead and Sales System

Project implementation and evaluation report - 3 December 2026

## Abstract

SalesGenie AI demonstrates a B2B sales workflow that connects a business description to an ideal customer profile, API-based lead research, explainable qualification, grounded outreach drafting, reply handling and CRM updates. A React interface exposes the workflow to a registered user. An Express backend validates requests, enforces ownership and coordinates specialized agents with LangGraph. PostgreSQL stores CRM records and durable workflow history; pgvector stores embeddings of the user's product knowledge. The language model supports structured generation and bounded tool selection, while application code controls authorization, scoring, review gates and persistence. The prototype demonstrates autonomy within explicit limits rather than unrestricted outbound automation. Automated tests use mocked external providers. The report distinguishes implementation evidence from the real-world quality measurements that still require independent labels and human review.

## Chapter 1 - Introduction

### 1.1 Problem statement and motivation

B2B prospecting involves several related decisions: defining a suitable customer, finding contacts, checking incomplete evidence, understanding the product, drafting a relevant introduction and tracking the next action. When these decisions are handled separately, source context and review decisions can become difficult to follow. A generated message alone does not establish that its recipient fits the business or that its product claims are supported.

The project therefore aims to build an inspectable workflow rather than only a conversational interface. Its objectives are to share validated context between specialized responsibilities, demonstrate external tool use, ground generated product claims in saved sources, handle uncertainty through review, persist progress across interruptions and evaluate reliability without spending live API allowance during tests.

The primary user is a sales user managing one or more products or campaigns. The student developer needs understandable Express layers and reproducible commands. The course evaluator needs to see agent responsibilities, data flow, evidence, failure handling and a repeatable demonstration.

### 1.2 Project objectives

- Connect the B2B sales process through specialized, stateful agent responsibilities.
- Use external provider tools for application discovery and reserve the CSV for independent evaluation.
- Ground outreach in current product sources and preserve evidence alongside decisions.
- Pause at fit, draft and ambiguous-reply reviews instead of guessing missing facts.
- Demonstrate private workspaces, durable recovery and retry-safe CRM updates.

### 1.3 Intended users

Sales users manage products, customer criteria and prospective contacts. The student developer maintains a familiar React/Express application. The evaluator inspects tool use, conditional routing, retrieval, persistence and the evidence behind each decision.

## Chapter 2 - Background and Requirements

### 2.1 Technical background

LangGraph provides graph-based orchestration for workflows that need durable state and human involvement [1]. SalesGenie uses explicit stages and review interruptions to keep a run inspectable. Specialized agents in this project are responsibilities within a coordinated application workflow; they are not separate trained models or autonomous servers.

Retrieval-augmented generation combines a generation step with retrieved external knowledge [2]. SalesGenie applies that principle to user-owned product documents: relevant passages are retrieved before drafting, and the resulting claims must reference saved evidence. This implementation does not reproduce the training method or benchmark results from the research paper.

Sentence embeddings allow related texts to be compared in a vector space [3]. The application uses a pinned MiniLM embedding model through Transformers.js, with normalized 384-dimensional vectors. pgvector adds vector storage and similarity operations to PostgreSQL [4]. Relational CRM records and vectors therefore use one PostgreSQL service with different table/column responsibilities rather than two unrelated database servers.

### 2.2 Functional requirements and scope

| Requirement | Implemented behavior | Evidence |
| --- | --- | --- |
| Public access and private workspaces | Register, login, session restoration and logout; owner-scoped CRM data. | Auth, registration and ownership tests. |
| Business context | Multiple business profiles and versioned, selected ICPs. | Profile/ICP routes, services and frontend. |
| External research | Free company discovery (up to 100 results), separately budgeted domain/contact lookup and verification, and automatic campaign saving; manual imports remain optional. | Hunter adapters and mocked HTTP/database tests. |
| Explainable fit | Deterministic score factors, mandatory matching checks, missing-evidence uncertainty and saved human review. | Scoring, qualifications and review tests. |
| Grounded drafting | Automatically prepare the saved business brief, retrieve passages, expose source snapshots, validate claims and require review. | Knowledge retrieval and outreach tests. |
| Agent orchestration | Conditional LangGraph routing with persistent checkpoints, bounded state and resume validation. | Graph, workflow restart and database tests. |
| CRM feedback | Simulated contacts/replies, opt-out suppression, opportunities, timeline and dashboard counts. | Outreach full-flow and reporting tests. |
| Evaluation | Separate offline metrics, private input handling and human draft rubric. | Evaluation commands and tests. |

Real email/SMS sending, contact scraping, model training, a separate MCP server and production hosting are outside this prototype's default scope. No claim is made that a simulated opportunity is an actual sale.

Non-functional requirements include private ownership boundaries, controlled provider errors, bounded input and execution budgets, retry-safe side effects, traceable source references, accessible controls, responsive layouts and reproducible local setup. Browser-level accessibility and mobile acceptance remain user verification tasks.

### 2.3 Non-functional requirements

| ID | Requirement | Implementation approach |
| --- | --- | --- |
| NFR-01 | Private access | Session-derived ownership and protected endpoints. |
| NFR-02 | Bounded execution | Input limits, provider deadlines and workflow budgets. |
| NFR-03 | Recoverable progress | Durable checkpoints, leases and validated resume requests. |
| NFR-04 | Traceability | Stored evidence, source versions, review decisions and activity history. |
| NFR-05 | Reproducibility | Versioned migrations, isolated tests and deterministic synthetic fixtures. |
| NFR-06 | Usability | Responsive screens, keyboard focus, readable states and persistent themes. |

## Chapter 3 - System Design

### 3.1 Architecture and technology stack

The browser runs React, TypeScript, React Router and Tailwind. It submits requests through a same-origin Vite proxy during local development. Express applies the session and origin boundary, then routes a request through a controller to a service. Services perform Prisma queries and call integrations through injectable adapters. A backend workflow worker claims queued runs and executes LangGraph using a PostgreSQL checkpointer.

![Figure 3.1. System architecture and integration boundaries](deliverables/assets/architecture.png)

| Layer | Technology and purpose |
| --- | --- |
| Interface | React 19, Vite, TypeScript, Tailwind 4, Onest and reduced-motion-aware Lenis scrolling on the homepage. |
| API | Express 5; separate routes, controllers, services, middleware, validators and utilities. |
| Persistence | Prisma 7 with PostgreSQL adapter; versioned SQL migrations. |
| Orchestration | LangChain core tools, ChatGroq adapter, LangGraph and PostgreSQL checkpoints. |
| Retrieval | Transformers.js 3.8.1; q8 Xenova/all-MiniLM-L6-v2, normalized 384-dimensional embeddings. |
| Local infrastructure | Docker Compose pgvector/PostgreSQL 17; app database port 5433 and isolated test database port 5434. |

The backend remains a conventional Express application. Agent logic is added in services and graph nodes, rather than replacing HTTP routing or giving the model direct unrestricted database access.

### 3.2 Agents and shared workflow state

| Responsibility | Inputs and behavior | Output or handoff |
| --- | --- | --- |
| BusinessProfileAgent | Validated description and explicit business targets; model proposes a structured ICP. | Stored ICP version; human selects the active profile. |
| LeadFinderAgent | Backend inspects saved leads; the LLM chooses an allowed discovery/contact action using the ICP, available evidence, previous outcomes and the user's company budget. | Reused suitable leads or automatically saved provider-returned contacts with provenance. |
| QualifierAgent | Stored facts and ICP; deterministic matching and score with optional grounded evidence prioritization. | Qualification record and possible fit-review pause. |
| OutreachAgent | Automatically prepare owned business knowledge; retrieve context; the LLM selects cited product excerpts. | Grounded draft requiring saved approval. |
| ResponseAgent | Rules classify clear replies; optional model advice handles ambiguity; the LLM drafts sourced follow-up content. | Intent/review outcome and a sourced follow-up draft for an eligible saved reply. |
| CRMUpdateAgent | Deterministic transactions validate response outcome, ownership and recipient identity; no model call. | Idempotent stage/activity/opportunity updates and suppression. |

Automatic campaigns assess saved-lead fit, freshness, suppression and contact history before research. The research model sees the ICP, saved facts, previous results and allowances, then selects a validated tool or finishes. Returned records are saved with agent provenance and a bounded lead goal. The graph routes through ICP selection, research, qualification, draft review, simulated contact, reply review, grounded follow-up review and CRM update. It can stop at review, resume after a saved decision or terminate with a safe error. Fit-only runs use saved leads without Hunter or Groq when both external research and draft preparation are disabled.

Shared state contains versioned run identity, owner/profile/ICP references, stage, bounded lead/qualification/review/draft/reply IDs, scores, usage and controlled error codes. It avoids raw provider payloads, credentials and entire documents. Current per-run ceilings are three selected leads, 30 steps, sixteen model calls and ten tool calls. The saved company-lookup ceiling is chosen by the user from one to five, with a default of one. Up to ten contacts can be saved per looked-up company; the three-selected-lead ceiling controls the downstream qualification/outreach batch, not the total number of imported CRM contacts. These are application limits, not provider account balances. Standalone user-triggered operations can have separate counters.

LangChain DynamicStructuredTool wrappers expose validated operations including finding saved leads, scoring, retrieving knowledge, saving CRM activity, searching companies, finding business contacts and verifying business email. External tools require the launch option and consume durable audit reservations. Tool use does not require building an MCP server; the wrappers are internal application capabilities.

### 3.3 Data model and ownership

Users own business profiles, leads, research evidence, knowledge documents, qualifications, reviews, workflows, drafts, replies and opportunities. The acting user is derived from the session. Request bodies cannot choose the owner. Company evidence can be referenced by owned lead records; authenticated saved-result lookup and cache reuse remain owner scoped.

| Group | Main records and relationships |
| --- | --- |
| Access | Users have sessions; session token digests are stored instead of raw tokens. |
| Business | Profiles have ICP versions and one selected ICP ID. |
| Research | Company/contact search evidence, reviewed prospects, provider usage and verification records. |
| CRM | Leads reference optional companies; qualifications connect a lead to an ICP; review items record decisions. |
| Knowledge | A profile owns versioned source documents; documents contain chunks with model-specific vector records. |
| Workflow | Run state, events, durable checkpoint data and tool-audit history. |
| Engagement | Drafts, simulated activities, replies, follow-up reviews, suppressions and simulated opportunities. |

Prisma migrations create and evolve these tables in a repeatable sequence. The integration runner validates a dedicated database identity before applying migrations; it never falls back to the development database. Unique constraints and transactional service operations support retry-safe writes. A contact email is unique within its owner, allowing two users to maintain independent CRMs.

![Figure 3.2. Logical data model - grouped entities and ownership](deliverables/assets/data-model.png)

## Chapter 4 - Implementation

### 4.1 Explainable qualification

The current deterministic weights are industry 35, region/country 25, company size 20 and job role 20. A High Fit score begins at 75, Medium Fit at 40, and Low Fit is below 40. Numeric categories alone do not authorize drafting: mandatory industry/region mismatches exclude a lead; unknown facts and threshold-borderline cases can require review. A low category without uncertainty is not a claim of buying intent.

Size matching uses range containment. Missing evidence remains unknown rather than becoming an invented field or receiving assumed points. Qualifications retain a snapshot and a fingerprint of their input facts, source timestamps, profile and ICP. Changed evidence invalidates earlier fit decisions. Fit approval and draft approval are separate actions.

The LLM can identify useful evidence or propose structured content, but it does not overwrite the deterministic score or persist arbitrary database changes. The backend validates model output and controls the resulting writes.

### 4.2 Retrieval and grounded generation

Before either manual Generate draft or automatic campaign drafting, the backend prepares a versioned Business profile brief from the user's saved business description and notes. Re-entering the same product information is unnecessary. Preparation occurs on explicit drafting, not when a page is opened. The user can also save additional source text under a business profile with source name, location and version. The backend creates overlapping chunks using a versioned chunking procedure. Local MiniLM produces normalized vectors for those chunks; model revision and input hashes allow reuse and prevent accidental cross-model comparison. Search is scoped to the authenticated owner and selected business context.

Draft preparation includes the owned product description alongside recipient facts or the saved reply in its retrieval query, then passes bounded passages from current prepared source versions to the model. A live preflight exposed recipient-only queries returning no match; contextual queries retrieved the actual brief in all four checked initial/follow-up cases at the unchanged similarity threshold. Structured output must reference valid saved passages. Unsupported or unavailable evidence holds the draft instead of silently accepting a claim. Generation, approval and simulated contact are separate stages. The worker resumes automatic campaigns after saved reviews or replies without creating approvals. Eligible replies trigger question-specific retrieval and a separate sourced response draft. A newer reply or opt-out blocks stale use; one reviewed follow-up batch completes the prototype conversation. Review does not authorize a real email operation, because no production sending integration is enabled.

The model artifact recorded in source is 22,972,370 bytes for the quantized ONNX weights; total cache/runtime storage is larger and is not represented by that single-file figure. The model revision is pinned. Initial preparation downloads model assets, while normal runtime indexing expects the cached model and does not upload product text to Hugging Face.

![Figure 4.1. Retrieval and source validation pipeline](deliverables/assets/rag.png)

The business profile identifies the product; its selected ICP identifies the intended customers. Multiple ICP versions for one profile share that profile's source documents. A different product uses a different profile. The CSV is never the source of product knowledge. Customer reply text supplies the incoming question or intent, while the owned product passages supply supported product facts for a follow-up.

Each new outreach or follow-up draft stores a retrieval snapshot in its grounding JSON: the source profile and ICP, product description, retrieval question, available embedding-model metadata, exact retrieved passages, source versions and similarity scores. The Product context used panel displays these snapshots and distinguishes cited passages from retrieved but uncited passages. Similarity is a retrieval ranking value, not an answer-confidence percentage or proof of factual truth. Older drafts without a snapshot are labelled accordingly rather than receiving reconstructed historical evidence. A saved snapshot remains historical when a later source edit makes the draft stale.

### 4.3 User interface and application flow

The approved Studio design is implemented as a public homepage, authentication screens and a shared workspace shell. It uses a restrained blue palette, large medium-weight headings, rounded framed sections and hairline workflow rows. Persistent Light/Dark controls use semantic theme tokens. Fonts are served locally. Landing-page motion respects reduced-motion preferences and cleans up observers/animation frames.

The primary Find leads action reuses suitable saved leads, discovers up to 100 company suggestions and lets the model choose contact lookups within a saved user budget of one to five companies. Valid returned contacts are saved and displayed automatically. Where suitable saved leads exist, they are reused while preserving a slot for a newly researched contact. All imported contacts remain in Leads; only up to three contacts are selected for qualification in the run. This action alone does not enable outreach drafting. A full campaign must enable Prepare sourced outreach drafts to continue into draft generation. Manual company discovery, contact review and Add to leads remain available. Lead lists refresh while visible; owners can delete a lead after confirmation. Navigation also exposes campaigns, product knowledge and review queues. Automated server rendering checks 13 screens in both themes; interactive browser acceptance remains pending.

### 4.4 Discovery, paid lookups and application allowances

Hunter Discover supplies company suggestions without charging search credits and supports up to 100 companies per response; paid pagination is outside the current free-plan flow [5]. The application therefore removes its former monthly/daily discovery-attempt quotas, while retaining cache reuse and basic request-rate/concurrency protection. Provider access, rate limits and any account-specific natural-language query allowances still apply. A saved company is an account-level prospect; a contact lead is a person or email associated with that company.

Domain Search receives the saved company's domain, not an invented company identifier. It requests up to ten contacts per domain. Hunter documents one Search credit for one to ten returned addresses per domain on its Data Plan API; plan rules and the actual account balance remain provider-controlled [6]. Separate domains have separate lookup exposure. The app's configurable monthly, daily and per-user daily contact caps count live attempts, including failures, rather than displaying Hunter's remaining balance. Fresh cache reads do not consume those app attempts. The campaign's one-to-five-company ceiling is a separate upper bound that also counts cached company lookups; the agent can stop earlier when the lead goal is met.

The backend reads contact caps from HUNTER_CONTACT_MONTHLY_LIMIT, HUNTER_CONTACT_DAILY_LIMIT and HUNTER_CONTACT_USER_DAILY_LIMIT in backend/.env. Verification uses a separate HUNTER_VERIFICATION prefix. Shared daily/monthly caps combine all users of that database; the per-user cap applies to the authenticated user. Calendar counters use UTC, so the daily window resets at 05:00 Pakistan time. Saving .env requires a backend restart. Increasing an app cap does not purchase provider credits or retry an old failed run. Timeout means no response arrived before the deadline; it does not by itself establish quota exhaustion.

### 4.5 Bounded decisions and visible uncertainty

Saved leads are inspected before the research model is called. Once fresh company suggestions exist, only contact lookup or finish is available to the automatic research decision; the model cannot repeatedly discover companies merely because metadata is incomplete or rerun an unnecessary saved-lead scan. When contact allowance is exhausted, the backend stops before more model/provider requests unless a fresh owned contact cache can be reused. A smaller available cache constrains the effective requested contact count. Model rate limits, timeouts and invalid decisions receive distinct safe failure summaries without automatic retries.

Hunter name/domain suggestions do not establish current operating status, industry, size or buying intent. The model may choose a bounded exploratory lookup with an explicit uncertainty reason, while deterministic qualification checks the returned facts later. A current company-status evidence source is not yet connected; confirmed closure detection is pending, and the application must not describe an unknown-status company as verified active or closed. Seven fictional sample profiles and product-specific questions in samplebusiness.md support manual comparison of the product brief, retrieved passage and generated draft; they are test inputs rather than independently measured answer-quality results.

## Chapter 5 - Testing and Evaluation

### 5.1 Verification strategy and observed results

The evidence ledger is `docs/deliverables/verification.json`; it records check results, scope and commands. Regular tests combine unit checks and HTTP integration using injected stores/providers. Database tests use a real isolated PostgreSQL service and mocked Hunter/Groq/embedding adapters. The graph tests execute actual orchestration code while avoiding live account usage.

| Check | Observed result and interpretation |
| --- | --- |
| Backend regular suite | 141 tests passed in the recorded run; no live Hunter/Groq calls. |
| Database suite | 32 tests passed; includes automatic campaign saving/reuse/follow-up, allowances,  migrations, owner isolation, retries, restart/review handling, reporting and demo seed. Extended full-flow reporting assertions also pass in a focused run. |
| Frontend | Production build passes; 13 screens × 2 themes = 26 server-render checks pass. |
| Offline fit harness | 12 author-written synthetic cases; zero provider calls and zero CRM writes. |
| Browser/live verification | Real Groq/Hunter workflow completed; four sourced drafts, reply branches, opt-out and replay checks passed. Browser/human quality review pending. |

The database runner's original 60-second child-process deadline was too short for the expanded suite on this machine. It was increased to 180 seconds for the complete test process. This changes the test harness deadline, not provider request timeouts or application workflow budgets.

### 5.2 Evaluation method and interpretation

The supplied B2B CSV is reserved for offline evaluation, not CRM import. The user authorized local evaluation. An audit found 763 source records, 98 missing industry values and no company-size column. A fixed purposive sample of 20 records was frozen before predictions, split into ten development and ten held-out cases. Five positive and fifteen negative reference labels were assigned by the assistant against the written business target; independent human confirmation remains pending. The source hash, private review worksheet and aggregates are recorded in docs/EVALUATION_RESULTS.md and docs/evaluation/real-results.json. Raw contacts remain private; redistribution licensing has not been independently verified.

On this small diagnostic, industry/region filtering gives development TP=2, TN=8, FP=0, FN=0 and held-out TP=3, TN=7, FP=0, FN=0. Precision, recall, F1 and accuracy are 1.0 for this narrow filter only. It does not establish full lead quality, buying intent or population accuracy. Exact-title score matching fails to recognize several semantically relevant titles suggested by the business reference. Score-only and automatic-approval decisions produce no positives: development accuracy is 0.80 and held-out accuracy is 0.70, with recall/F1 0 and precision undefined. All twenty lack company size. Routing explicitly excludes fifteen records and sends five to review; zero are approved automatically. A withheld approval must not be described as a definitive unsuitable-lead prediction. Offline measurement makes zero provider calls and zero CRM writes; a separate real Groq ICP has been generated and saved for the functional demo.

The synthetic harness contains six development and six held-out labeled cases. Each split produces TP=2, TN=4, FP=0 and FN=0 for the rule baseline and automatic gate in the recorded run. Precision, recall, F1 and accuracy are 1.0 for these deliberately simple fixtures. The same scenario patterns repeat across the synthetic splits; they are a software harness check, not an independent real-world generalization experiment. They must not be presented as 100% real lead accuracy.

Precision is TP/(TP+FP), recall is TP/(TP+FN), F1 is 2TP/(2TP+FP+FN), and accuracy is (TP+TN)/N. Undefined ratios are reported as null. Full-flow comparison requires separately recorded final decisions on exactly the same labeled IDs, with reviewer involvement disclosed. The built-in automatic-gate ablation is not an LLM benchmark.

Draft evaluation uses a human 1–5 rubric for relevance, personalization, source support, tone and call to action. Its command aggregates submitted ratings, measured durations, model calls, estimated costs and failures without pretending to independently judge them. No human ratings or live token-cost measurements have been recorded yet. Synthetic reply outcomes do not estimate sales conversion.

The separate saved functional demonstration completed with two fictional reuse fixtures and one real Hunter contact, using one company search and one contact lookup. The durable run recorded 12 steps, two tool calls and six workflow model calls; separate ICP generation and earlier failed local attempts are excluded from that per-run counter. Three initial drafts and one follow-up were generated and approved using explicitly labelled automated evaluation decisions. Post-run checks verified all five claim excerpts against their five citations in owned sources. Three prescribed clear replies exercised interested, not-interested and unsubscribe handling, yielding one simulated opportunity and one persisted opt-out. Four contact activities are labelled simulated; no real messages were sent. A further opted-out simulation was blocked, a completed workflow refused replay, and both account login and cross-user isolation checks passed. These are functional branch checks rather than a natural-language classification or sales-conversion benchmark. Independent human reference labels, draft ratings and browser acceptance remain pending. Measured evidence is saved in docs/evaluation/live-demo-results.json.

### 5.3 Acceptance evidence and remaining evaluation

| Area | Evidence available | Remaining acceptance |
| --- | --- | --- |
| API and rules | Unit and HTTP checks with controlled providers. | User end-to-end browser rehearsal. |
| Persistence and recovery | Isolated PostgreSQL, review, retry and worker tests. | Observe the selected demonstration on the user account. |
| Lead-fit measurement | Synthetic harness and measured 20-record real-data diagnostic. | Independent reference-label confirmation and representative external validation. |
| Draft quality | Grounding checks and human-rating rubric. | Independent human ratings of generated drafts. |
| Deployment | Documented local Docker and npm setup. | Course decision on whether public hosting is required. |

## Chapter 6 - Security and Reliability

Scrypt hashes protect passwords. Sessions use random tokens, stored digests, HttpOnly/SameSite cookies, expiry checks and Secure cookies in production. Mutation requests require an allowed origin. API responses use no-store and anti-sniffing/frame headers. Input, model and tool outputs are bounded and validated. Errors avoid raw provider secrets. Owner-isolation tests cover the key stored resources.

Unsubscribe takes priority and writes an owner-scoped suppression hash before future outreach decisions. Retried responses and graph actions must preserve a single logical activity/opportunity. Recreated contacts remain blocked by suppression. Product-source changes and recipient identity changes invalidate stale drafts or decisions.

Remaining production limitations include process-local authentication rate limits, absent password recovery/email verification, deployment origin/HTTPS configuration, retention and checkpoint deletion policy, backups and independent security testing. These are documented in `docs/SECURITY.md`. This report approves no public deployment or real campaign.

## Chapter 7 - Demonstration and Conclusion

### 7.1 Reproducible demonstration

Run Docker PostgreSQL, apply migrations, start the backend/frontend and register a normal account. Set DEMO_OWNER_EMAIL to that account and run demo:seed. The seed creates an owner-scoped fictional StockPilot profile, a prewritten selected ICP, three synthetic contacts and two product sources. It does not call a provider, overwrite the password or reset previous progress.

For an offline demonstration, start a fit-only workflow with external research and draft preparation disabled. Inspect uncertain fit review, lead evidence, timeline and dashboard. For a reviewed model-assisted demonstration, explicitly enable draft preparation. The campaign prepares the business brief and cached local embeddings automatically. For a manual demonstration, open an approved lead, select its eligible qualification and choose Generate draft; the same preparation is applied without duplicate product entry. Approve a sourced draft, simulate contact, save a simulated reply, resolve ambiguity if needed and resume the workflow. Use unsubscribe on a separate suitable path and confirm further drafting is blocked. A live Hunter example is optional and must be explicitly chosen by the operator.

Exact commands and expected checkpoints are in `docs/DEMO.md`; browser outcomes must be recorded after the user performs them. The selected delivery remains a local demo. If the course requires hosting, deployment becomes a separate reviewed task.

### 7.2 Conclusion and future work

The implemented prototype connects specialized responsibilities through a persistent and reviewable sales workflow. It demonstrates structured LLM generation, external tools, local retrieval, conditional routing and transactional CRM updates within a conventional web application. Automated evidence supports its tested behavior and failure boundaries. Real-world qualification quality, draft usefulness, live-provider performance and browser usability require the pending evaluations; this report does not infer them from passing software tests.

Future work can connect a current company-status evidence source and add independently labeled evaluation, additional provider adapters, observed cost instrumentation, account recovery, deployment hardening and carefully authorized outbound messaging. These extensions should preserve ownership, evidence provenance and review controls.

## References

[1] LangChain. LangGraph overview, JavaScript documentation. https://docs.langchain.com/oss/javascript/langgraph/overview (accessed 1 December 2026).

[2] Lewis et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. 2020. https://arxiv.org/abs/2005.11401

[3] Reimers and Gurevych. Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks. 2019. https://aclanthology.org/D19-1410/

[4] pgvector maintainers. pgvector source and documentation. https://github.com/pgvector/pgvector (accessed 1 December 2026).

[5] Hunter. API V2 reference: Discover and Domain Search. https://hunter.io/api-documentation/v2 (accessed 3 December 2026).

[6] Hunter Help Center. Hunter API for Data Plans. https://help.hunter.io/en/articles/12149400-hunter-api-for-data-plans (accessed 3 December 2026).

Primary implementation evidence: `backend/src/services/ai/sales-graph.ts`, `workflow-state.ts`, `agent-tools.ts`, `embeddings.ts`; services for qualification, retrieval, outreach, responses, CRM reporting and demo seed; `backend/prisma/schema.prisma`; `backend/evaluation/`; `backend/test/`; `frontend/src/`; `frontend/check-ui.mjs`; and `.github/workflows/checks.yml`.

Project requirements derive from the supplied proposal documents, `prompt.md`, `docs/PRD.md` and the user's later decisions: Hunter for application discovery, the CSV reserved for evaluation, local embeddings and simulated outreach. Later explicit user decisions take precedence over earlier proposal assumptions.

## Appendix A - Reproduction Commands

Run from the repository root unless stated otherwise. Keep the frontend and backend in separate terminals.

```powershell
docker compose up -d db
npm run db:migrate --prefix backend
npm run workflows:setup --prefix backend
npm run dev --prefix backend
npm run dev --prefix frontend
```

For isolated verification:

```powershell
docker compose --profile test up -d db-test
npm test --prefix backend
npm run test:db --prefix backend
npm run build --prefix frontend
npm run test:ui --prefix frontend
npm run eval:leads --prefix backend
```

Set DEMO_OWNER_EMAIL to an already registered account before running demo:seed. Both manual Generate draft and automatic campaigns prepare the saved business brief and current local source embeddings before permitted model-enabled drafting; standalone knowledge preparation remains available. Consult docs/DEMO.md for the exact review checkpoints.
