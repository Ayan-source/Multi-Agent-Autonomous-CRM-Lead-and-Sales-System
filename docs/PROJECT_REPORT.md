# SalesGenie AI

## Multi-Agent CRM Lead and Sales Workflow

Implementation and evaluation report · 1 December 2026

Status: implemented local prototype. Automated verification is reported below. Browser acceptance, real held-out dataset evaluation, human draft ratings and live-provider quality measurements remain pending. Contact and reply outcomes are simulated.

## Abstract

SalesGenie AI demonstrates a B2B sales workflow that connects a business description to an ideal customer profile, API-based lead research, explainable qualification, grounded outreach drafting, reply handling and CRM updates. A React interface exposes the workflow to a registered user. An Express backend validates requests, enforces ownership and coordinates specialized agents with LangGraph. PostgreSQL stores CRM records and durable workflow history; pgvector stores embeddings of the user's product knowledge. The language model supports structured generation and bounded tool selection, while application code controls authorization, scoring, review gates and persistence. The prototype demonstrates autonomy within explicit limits rather than unrestricted outbound automation. Automated tests use mocked external providers. The report distinguishes implementation evidence from the real-world quality measurements that still require independent labels and human review.

## 1. Problem and project objectives

B2B prospecting involves several related decisions: defining a suitable customer, finding contacts, checking incomplete evidence, understanding the product, drafting a relevant introduction and tracking the next action. When these decisions are handled separately, source context and review decisions can become difficult to follow. A generated message alone does not establish that its recipient fits the business or that its product claims are supported.

The project therefore aims to build an inspectable workflow rather than only a conversational interface. Its objectives are to share validated context between specialized responsibilities, demonstrate external tool use, ground generated product claims in saved sources, handle uncertainty through review, persist progress across interruptions and evaluate reliability without spending live API allowance during tests.

The primary user is a sales user managing one or more products or campaigns. The student developer needs understandable Express layers and reproducible commands. The course evaluator needs to see agent responsibilities, data flow, evidence, failure handling and a repeatable demonstration.

## 2. Requirements and scope

| Requirement | Implemented behavior | Evidence |
| --- | --- | --- |
| Public access and private workspaces | Register, login, session restoration and logout; owner-scoped CRM data. | Auth, registration and ownership tests. |
| Business context | Multiple business profiles and versioned, selected ICPs. | Profile/ICP routes, services and frontend. |
| External research | Hunter company discovery, contact lookup and email verification with bounded attempts and reviewed imports. | Hunter adapters and mocked HTTP/database tests. |
| Explainable fit | Deterministic score factors, mandatory matching checks, missing-evidence uncertainty and saved human review. | Scoring, qualifications and review tests. |
| Grounded drafting | Retrieve prepared product passages, validate structured draft claims, then require review. | Knowledge retrieval and outreach tests. |
| Agent orchestration | Conditional LangGraph routing with persistent checkpoints, bounded state and resume validation. | Graph, workflow restart and database tests. |
| CRM feedback | Simulated contacts/replies, opt-out suppression, opportunities, timeline and dashboard counts. | Outreach full-flow and reporting tests. |
| Evaluation | Separate offline metrics, private input handling and human draft rubric. | Evaluation commands and tests. |

Real email/SMS sending, contact scraping, model training, a separate MCP server and production hosting are outside this prototype's default scope. No claim is made that a simulated opportunity is an actual sale.

Non-functional requirements include private ownership boundaries, controlled provider errors, bounded input and execution budgets, retry-safe side effects, traceable source references, accessible controls, responsive layouts and reproducible local setup. Browser-level accessibility and mobile acceptance remain user verification tasks.

## 3. Background and design rationale

LangGraph provides graph-based orchestration for workflows that need durable state and human involvement [1]. SalesGenie uses explicit stages and review interruptions to keep a run inspectable. Specialized agents in this project are responsibilities within a coordinated application workflow; they are not separate trained models or autonomous servers.

Retrieval-augmented generation combines a generation step with retrieved external knowledge [2]. SalesGenie applies that principle to user-owned product documents: relevant passages are retrieved before drafting, and the resulting claims must reference saved evidence. This implementation does not reproduce the training method or benchmark results from the research paper.

Sentence embeddings allow related texts to be compared in a vector space [3]. The application uses a pinned MiniLM embedding model through Transformers.js, with normalized 384-dimensional vectors. pgvector adds vector storage and similarity operations to PostgreSQL [4]. Relational CRM records and vectors therefore use one PostgreSQL service with different table/column responsibilities rather than two unrelated database servers.

## 4. System architecture

The browser runs React, TypeScript, React Router and Tailwind. It submits requests through a same-origin Vite proxy during local development. Express applies the session and origin boundary, then routes a request through a controller to a service. Services perform Prisma queries and call integrations through injectable adapters. A backend workflow worker claims queued runs and executes LangGraph using a PostgreSQL checkpointer.

```text
React browser interface
    ↓ same-origin HTTP / session cookie
Express routes → controllers → validated services
    ├─ Prisma → PostgreSQL CRM and workflow records
    ├─ LangGraph worker → persistent checkpoints / review pauses
    ├─ Hunter adapter → company/contact/verification APIs
    ├─ Groq adapter → structured language-model output
    └─ Local MiniLM → pgvector product knowledge retrieval

Reserved CSV → separate offline evaluation only
```

| Layer | Technology and purpose |
| --- | --- |
| Interface | React 19, Vite, TypeScript, Tailwind 4, Onest and reduced-motion-aware Lenis scrolling on the homepage. |
| API | Express 5; separate routes, controllers, services, middleware, validators and utilities. |
| Persistence | Prisma 7 with PostgreSQL adapter; versioned SQL migrations. |
| Orchestration | LangChain core tools, ChatGroq adapter, LangGraph and PostgreSQL checkpoints. |
| Retrieval | Transformers.js 3.8.1; q8 Xenova/all-MiniLM-L6-v2, normalized 384-dimensional embeddings. |
| Local infrastructure | Docker Compose pgvector/PostgreSQL 17; app database port 5433 and isolated test database port 5434. |

The backend remains a conventional Express application. Agent logic is added in services and graph nodes, rather than replacing HTTP routing or giving the model direct unrestricted database access.

## 5. Agent responsibilities and orchestration

| Responsibility | Inputs and behavior | Output or handoff |
| --- | --- | --- |
| BusinessProfileAgent | Validated description and explicit business targets; model proposes a structured ICP. | Stored ICP version; human selects the active profile. |
| LeadFinderAgent | Selected ICP, saved leads and optional external-research permission. | Bounded candidate references or research evidence awaiting reviewed import. |
| QualifierAgent | Stored facts and ICP; deterministic matching and score with optional grounded evidence prioritization. | Qualification record and possible fit-review pause. |
| OutreachAgent | Eligible current qualification and prepared product passages. | Grounded draft requiring saved approval. |
| ResponseAgent | Explicitly submitted simulated reply. | Deterministic intent or model advice with unresolved cases routed to review. |
| CRMUpdateAgent | Validated response outcome, owner and current recipient identity. | Idempotent stage/activity/opportunity updates and suppression. |

The graph routes through ICP selection, research, qualification, draft review, simulated contact, reply review and CRM update. It can stop at review, resume after a saved decision or terminate with a safe error. Fit-only runs use saved leads without Hunter or Groq when both external research and draft preparation are disabled.

Shared state contains versioned run identity, owner/profile/ICP references, stage, bounded lead/qualification/review/draft/reply IDs, scores, usage and controlled error codes. It avoids raw provider payloads, credentials and entire documents. Current per-run ceilings are three leads, 30 steps, six model calls and ten tool calls. These are application limits, not provider account balances. Standalone user-triggered operations can have separate counters.

LangChain DynamicStructuredTool wrappers expose validated operations including finding saved leads, scoring, retrieving knowledge, saving CRM activity, searching companies, finding business contacts and verifying business email. External tools require the launch option and consume durable audit reservations. Tool use does not require building an MCP server; the wrappers are internal application capabilities.

## 6. Data model and ownership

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

## 7. Qualification and uncertainty

The current deterministic weights are industry 35, region/country 25, company size 20 and job role 20. A High Fit score begins at 75, Medium Fit at 40, and Low Fit is below 40. Numeric categories alone do not authorize drafting: mandatory industry/region mismatches exclude a lead; unknown facts and threshold-borderline cases can require review. A low category without uncertainty is not a claim of buying intent.

Size matching uses range containment. Missing evidence remains unknown rather than becoming an invented field or receiving assumed points. Qualifications retain a snapshot and a fingerprint of their input facts, source timestamps, profile and ICP. Changed evidence invalidates earlier fit decisions. Fit approval and draft approval are separate actions.

The LLM can identify useful evidence or propose structured content, but it does not overwrite the deterministic score or persist arbitrary database changes. The backend validates model output and controls the resulting writes.

## 8. RAG and grounded outreach

The user saves source text under a business profile with source name, location and version. The backend creates overlapping chunks using a versioned chunking procedure. Local MiniLM produces normalized vectors for those chunks; model revision and input hashes allow reuse and prevent accidental cross-model comparison. Search is scoped to the authenticated owner and selected business context.

Draft preparation retrieves relevant passages from current prepared source versions and passes bounded evidence to the model. Structured output must reference valid saved passages. Unsupported or unavailable evidence holds the draft instead of silently accepting a claim. Generation, approval and simulated contact are separate stages. Review does not authorize a real email operation, because no production sending integration is enabled.

The model artifact recorded in source is 22,972,370 bytes for the quantized ONNX weights; total cache/runtime storage is larger and is not represented by that single-file figure. The model revision is pinned. Initial preparation downloads model assets, while normal runtime indexing expects the cached model and does not upload product text to Hugging Face.

## 9. Interface and user workflow

The approved Studio design is implemented as a public homepage, authentication screens and a shared workspace shell. It uses a restrained blue palette, large medium-weight headings, rounded framed sections and hairline workflow rows. Persistent Light/Dark controls use semantic theme tokens. Fonts are served locally. Landing-page motion respects reduced-motion preferences and cleans up observers/animation frames.

The authenticated navigation opens the dashboard, business profiles, saved companies, leads, workflows, product knowledge, fit reviews and reply reviews. Existing feature forms retain their backend contracts. Errors, loading states, empty lists and disabled actions remain visible. Automated server rendering checks 13 screens in both themes; this is not a substitute for browser navigation, keyboard or mobile testing.

## 10. Verification and observed evidence

The evidence ledger is `docs/deliverables/verification.json`; it records check results, scope and commands. Regular tests combine unit checks and HTTP integration using injected stores/providers. Database tests use a real isolated PostgreSQL service and mocked Hunter/Groq/embedding adapters. The graph tests execute actual orchestration code while avoiding live account usage.

| Check | Observed result and interpretation |
| --- | --- |
| Backend regular suite | 124 tests passed in the recorded run; no live Hunter/Groq calls. |
| Database suite | 28 tests passed; includes migrations, owner isolation, retries, restart/review handling, reporting and demo seed. Extended full-flow reporting assertions also pass in a focused run. |
| Frontend | Production build passes; 13 screens × 2 themes = 26 server-render checks pass. |
| Offline fit harness | 12 author-written synthetic cases; zero provider calls and zero CRM writes. |
| Browser/live verification | Pending user review; no browser screenshots or live-model quality results are claimed. |

The database runner's original 60-second child-process deadline was too short for the expanded suite on this machine. It was increased to 180 seconds for the complete test process. This changes the test harness deadline, not provider request timeouts or application workflow budgets.

## 11. Evaluation method and current limits

The supplied B2B CSV is reserved for offline evaluation, not application lead discovery. Its permitted use remains unconfirmed. Real precision, recall, F1 and accuracy therefore remain unmeasured. Independent binary fit labels must be defined against a written ICP and split into development and held-out groups before examining final predictions. Duplicate contacts and unmatched labels are rejected. The CSV's missing company-size evidence remains null.

The synthetic harness contains six development and six held-out labeled cases. Each split produces TP=2, TN=4, FP=0 and FN=0 for the rule baseline and automatic gate in the recorded run. Precision, recall, F1 and accuracy are 1.0 for these deliberately simple fixtures. The same scenario patterns repeat across the synthetic splits; they are a software harness check, not an independent real-world generalization experiment. They must not be presented as 100% real lead accuracy.

Precision is TP/(TP+FP), recall is TP/(TP+FN), F1 is 2TP/(2TP+FP+FN), and accuracy is (TP+TN)/N. Undefined ratios are reported as null. Full-flow comparison requires separately recorded final decisions on exactly the same labeled IDs, with reviewer involvement disclosed. The built-in automatic-gate ablation is not an LLM benchmark.

Draft evaluation uses a human 1–5 rubric for relevance, personalization, source support, tone and call to action. Its command aggregates submitted ratings, measured durations, model calls, estimated costs and failures without pretending to independently judge them. No human ratings or live token-cost measurements have been recorded yet. Synthetic reply outcomes do not estimate sales conversion.

## 12. Security, privacy and reliability

Scrypt hashes protect passwords. Sessions use random tokens, stored digests, HttpOnly/SameSite cookies, expiry checks and Secure cookies in production. Mutation requests require an allowed origin. API responses use no-store and anti-sniffing/frame headers. Input, model and tool outputs are bounded and validated. Errors avoid raw provider secrets. Owner-isolation tests cover the key stored resources.

Unsubscribe takes priority and writes an owner-scoped suppression hash before future outreach decisions. Retried responses and graph actions must preserve a single logical activity/opportunity. Recreated contacts remain blocked by suppression. Product-source changes and recipient identity changes invalidate stale drafts or decisions.

Remaining production limitations include process-local authentication rate limits, absent password recovery/email verification, deployment origin/HTTPS configuration, retention and checkpoint deletion policy, backups and independent security testing. These are documented in `docs/SECURITY.md`. This report approves no public deployment or real campaign.

## 13. Reproducible demonstration

Run Docker PostgreSQL, apply migrations, start the backend/frontend and register a normal account. Set DEMO_OWNER_EMAIL to that account and run demo:seed. The seed creates an owner-scoped fictional StockPilot profile, a prewritten selected ICP, three synthetic contacts and two product sources. It does not call a provider, overwrite the password or reset previous progress.

For an offline demonstration, start a fit-only workflow with external research and draft preparation disabled. Inspect uncertain fit review, lead evidence, timeline and dashboard. For a reviewed model-assisted demonstration, prepare product embeddings, then explicitly enable draft preparation. Approve a sourced draft, simulate contact, save a simulated reply, resolve ambiguity if needed and resume the workflow. Use unsubscribe on a separate suitable path and confirm further drafting is blocked. A live Hunter example is optional and must be explicitly chosen by the operator.

Exact commands and expected checkpoints are in `docs/DEMO.md`; browser outcomes must be recorded after the user performs them. The selected delivery remains a local demo. If the course requires hosting, deployment becomes a separate reviewed task.

## 14. Conclusion and future work

The implemented prototype connects specialized responsibilities through a persistent and reviewable sales workflow. It demonstrates structured LLM generation, external tools, local retrieval, conditional routing and transactional CRM updates within a conventional web application. Automated evidence supports its tested behavior and failure boundaries. Real-world qualification quality, draft usefulness, live-provider performance and browser usability require the pending evaluations; this report does not infer them from passing software tests.

Future work can add independently labeled evaluation, additional provider adapters, observed cost instrumentation, account recovery, deployment hardening and carefully authorized outbound messaging. These extensions should preserve ownership, evidence provenance and review controls.

## References and implementation sources

[1] LangChain. LangGraph overview, JavaScript documentation. https://docs.langchain.com/oss/javascript/langgraph/overview (accessed 1 December 2026).

[2] Lewis et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. 2020. https://arxiv.org/abs/2005.11401

[3] Reimers and Gurevych. Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks. 2019. https://aclanthology.org/D19-1410/

[4] pgvector maintainers. pgvector source and documentation. https://github.com/pgvector/pgvector (accessed 1 December 2026).

Primary implementation evidence: `backend/src/services/ai/sales-graph.ts`, `workflow-state.ts`, `agent-tools.ts`, `embeddings.ts`; services for qualification, retrieval, outreach, responses, CRM reporting and demo seed; `backend/prisma/schema.prisma`; `backend/evaluation/`; `backend/test/`; `frontend/src/`; `frontend/check-ui.mjs`; and `.github/workflows/checks.yml`.

Project requirements derive from the supplied proposal documents, `prompt.md`, `docs/PRD.md` and the user's later decisions: Hunter for application discovery, the CSV reserved for evaluation, local embeddings and simulated outreach. Later explicit user decisions take precedence over earlier proposal assumptions.
