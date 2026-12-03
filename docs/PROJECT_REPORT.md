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
| ResponseAgent | Rules preserve clear opt-outs and direct intents; validated clear model intent can resolve product questions. Retrieve product facts for a follow-up or hand off to the human when unsupported. | Sourced draft awaiting approval, uncertain-intent review, or explicitly human-written reply with separate approval. |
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

The primary Find leads action reuses suitable saved leads, discovers up to 100 company suggestions and lets the model choose contact lookups within a saved user budget of one to five companies. Valid returned contacts are saved and displayed automatically. Where suitable saved leads exist, they are reused while preserving a slot for a newly researched contact. All imported contacts remain in Leads; only up to three contacts are selected for qualification in the run. This action alone does not enable outreach drafting. A full campaign must enable Prepare sourced outreach drafts to continue into draft generation. Manual company discovery, contact review and Add to leads remain available. Lead lists refresh while visible; owners can delete a lead after confirmation. Navigation also exposes campaigns, product knowledge and review queues. Automated server rendering checks 14 screens in both themes; interactive browser acceptance remains pending.

### 4.4 Discovery, paid lookups and application allowances

Hunter Discover supplies company suggestions without charging search credits and supports up to 100 companies per response; paid pagination is outside the current free-plan flow [5]. The application therefore removes its former monthly/daily discovery-attempt quotas, while retaining cache reuse and basic request-rate/concurrency protection. Provider access, rate limits and any account-specific natural-language query allowances still apply. A saved company is an account-level prospect; a contact lead is a person or email associated with that company.

Domain Search receives the saved company's domain, not an invented company identifier. It requests up to ten contacts per domain. Hunter documents one Search credit for one to ten returned addresses per domain on its Data Plan API; plan rules and the actual account balance remain provider-controlled [6]. Separate domains have separate lookup exposure. The app's configurable monthly, daily and per-user daily contact caps count live attempts, including failures, rather than displaying Hunter's remaining balance. Fresh cache reads do not consume those app attempts. The campaign's one-to-five-company ceiling is a separate upper bound that also counts cached company lookups; the agent can stop earlier when the lead goal is met.

The backend reads contact caps from HUNTER_CONTACT_MONTHLY_LIMIT, HUNTER_CONTACT_DAILY_LIMIT and HUNTER_CONTACT_USER_DAILY_LIMIT in backend/.env. Verification uses a separate HUNTER_VERIFICATION prefix. Shared daily/monthly caps combine all users of that database; the per-user cap applies to the authenticated user. Calendar counters use UTC, so the daily window resets at 05:00 Pakistan time. Saving .env requires a backend restart. Increasing an app cap does not purchase provider credits or retry an old failed run. Timeout means no response arrived before the deadline; it does not by itself establish quota exhaustion.

### 4.5 Bounded decisions and visible uncertainty

Saved leads are inspected before the research model is called. Once fresh company suggestions exist, only contact lookup or finish is available to the automatic research decision; the model cannot repeatedly discover companies merely because metadata is incomplete or rerun an unnecessary saved-lead scan. When contact allowance is exhausted, the backend stops before more model/provider requests unless a fresh owned contact cache can be reused. A smaller available cache constrains the effective requested contact count. Model rate limits, timeouts and invalid decisions receive distinct safe failure summaries without automatic retries.

Hunter name/domain suggestions do not establish current operating status, industry, size or buying intent. The model may choose a bounded exploratory lookup with an explicit uncertainty reason, while deterministic qualification checks the returned facts later. A current company-status evidence source is not yet connected; confirmed closure detection is pending, and the application must not describe an unknown-status company as verified active or closed. Seven fictional sample profiles and product-specific questions in samplebusiness.md support manual comparison of the product brief, retrieved passage and generated draft; they are test inputs rather than independently measured answer-quality results.

### 4.6 Current reply handling and review interface

ResponseAgent separates intent from a customer-facing answer. A clear product question is not proof of buying interest and does not create an opportunity by itself. Rules preserve explicit opt-outs; model-resolved intent requires a clear certainty flag and an exact excerpt from the customer's reply. Contradictory/uncertain replies remain pending human intent review. Automated intent resolution is labelled as model activity, never human draft approval.

Supported follow-ups use the selected product's automatically prepared business description/Notes and optional extra knowledge sources. A ready reply shows its actual text and saved retrieval evidence, then waits for approval. If no supported answer can be generated, the interface shows Your reply is needed with a human reply form and correction reason. The owner-written answer is stored as human_authored with the prior grounding retained; its text is not presented as AI-verified or source-supported. Saving does not approve or send it. A separate review is required, and current recipient, latest reply, ownership, source/fit and opt-out gates still apply. Real email/SMS delivery remains outside scope.

Each incoming reply opens its exact follow-up inline. Reloading only reads state; it never starts a model request. Product retrieval has a 45-second bound, separate from the model deadline. A generating record older than two minutes is labelled interrupted and can be explicitly retried where eligible. Duplicate retry submissions reuse the same child draft. Abandoned attempts cannot overwrite a replaced state.

Manual company discovery now supports Save all companies from an owned saved search without another provider call or contact import. Lead qualification supports reason-required fit decisions directly on pending cards. Overview totals open matching filtered lead/workflow lists; dedicated draft, fit and reply review queues preserve owner-scoped counts. These user-interface changes do not change the frozen dataset's qualification rules or manufacture evaluation labels.

## Chapter 5 - Testing and Evaluation

### 5.1 Evidence sources and current verification

Three evidence tracks are deliberately separate: (A) offline dataset evaluation measures labelled lead-filter and qualification decisions; (B) a saved real-API demonstration shows the historical Groq/Hunter workflow; (C) current controlled replay and automated regression exercise the latest implementation with mocked providers. These tracks use different inputs and cannot be pooled into one system-accuracy percentage. The dataset rerun was recorded on 2026-12-03; the saved live demonstration was recorded on 2 December 2026. No new live Hunter/Groq requests were made for this revision.

| Evidence track | Inputs and execution | What it establishes |
| --- | --- | --- |
| A. Dataset diagnostic | Frozen 20-record CSV sample; stored ICP; current matching/scoring code; provisional reference labels. | Precision, recall, F1, accuracy and review coverage for specific filtering/qualification decisions. |
| B. Saved live API demo | Real Groq ICP/drafts; one Hunter company search and one contact lookup; two synthetic reuse fixtures and one Hunter contact. | Functional provider integration and a completed bounded workflow; not a dataset accuracy benchmark. |
| C. Current controlled checks | Current services/graph with mocked providers, real isolated PostgreSQL and a privacy-preserving CSV walkthrough. | Ownership, deterministic checks, source validation, reply handoff, persistence and approval behavior; not independent LLM quality. |

| Current check | Observed result | Interpretation |
| --- | --- | --- |
| Regular backend suite | 145 passed; 0 failed. | Unit and HTTP integration checks; mocked external providers. |
| PostgreSQL suite | 32 passed; 0 failed. | Real isolated database, migrations, graph persistence, cache, review, human replies and suppression. |
| Frontend | Production build; 14 screens in two themes; 28 renders passed. | Screen rendering and content assertions; interactive browser acceptance remains pending. |
| Current offline walkthrough | 20 labelled CSV rows; seven documented stages; four mocked generation/classification calls. | Current production parsers and source checks exercised with injected passages; no live model or vector search in this replay. |
| Seven product samples | Fourteen feature/pricing excerpt cases checked with mocked generation. | Source text is extractable and accepted by the grounding path; not measured retrieval or answer accuracy. |

The full backend and database suites were rerun for this revision. The database child-process deadline is 180 seconds; this is a test-runner setting, not a provider timeout. All raw CSV contacts remain private, with no CSV-to-CRM import. Evidence files are docs/evaluation/real-results.json, current-walkthrough.json, live-demo-results.json and docs/deliverables/verification.json.

### 5.2 Track A - Dataset setup: business details and sample ICP

The fictional evaluation business is PipelineDesk, a sales workspace for professional-service firms. The supplied business description was: "It stores business contacts, compares contacts with an ideal customer profile, tracks review decisions and drafts source-cited follow-ups." Product notes identify contact/review history and sourced follow-ups as capabilities; pricing, invoicing, calendar integration and guaranteed sales outcomes are not supplied in this evaluation profile. The target is eight professional-service/technology industries, the United Kingdom, United States and Canada, with company size 1-200 employees. This evaluation profile is separate from the country-specific website samples.

BusinessProfileAgent previously generated the saved ICP through Groq. The current offline run reloaded and schema-validated that saved output; it did not make another model request. Explicit industry, region and size constraints were retained. Proposed roles remain model suggestions rather than verified customer titles. The following excerpt shows all target industries, regions, company size and proposed roles; the full stored object also includes rationale and unknowns.

```json
{
  "targetIndustries": [
    "Events Services",
    "Marketing And Advertising",
    "Accounting",
    "Design",
    "Information Technology And Services",
    "Computer Software",
    "Management Consulting",
    "Staffing And Recruiting"
  ],
  "regions": [
    "United Kingdom",
    "United States",
    "Canada"
  ],
  "companySize": "1-200",
  "jobRoles": [
    "Partner",
    "Principal",
    "Managing Director",
    "Senior Consultant",
    "Project Manager",
    "Account Manager",
    "Business Development Manager"
  ]
}
```

The source CSV contains 763 records, including 98 missing industry values and no company-size column. Its original SHA-256 was checked against the frozen manifest before rerunning. A purposive sample of 20 records was retained with the same 10 development/10 held-out split, five positive and fifteen negative assistant-authored reference labels. Labels follow the written professional-services rubric and remain provisional until independently reviewed. The held-out split is fixed, but is not independently blinded or population representative. Previous results were preserved under docs/evaluation/history/; current predictions use the same inputs and labels.

### 5.3 Track A - How the lead evaluation was performed

| Step | Input | Operation | Actual outcome / verdict |
| --- | --- | --- | --- |
| 1. Business target | PipelineDesk description and explicit customer criteria. | Define product facts separately from who should buy it. | Product/target separation documented; no inferred buying intent. |
| 2. ICP | Saved Groq JSON, generated from the same business target. | Validate schema and retain supplied industries, regions and size. | Constraint preservation passed; no independent ICP-quality score. |
| 3. Lead filtering | Twenty frozen CSV rows and the saved ICP. | Evaluation-only mapping, then the current mandatory industry/region filter. | Five matches and fifteen exclusions; narrow filter agrees with provisional labels. |
| 4. Qualification | Industry, region, title and unknown company size. | Apply current weighted rules and conservative automatic-approval gate. | Fifteen excluded; five require review; zero automatically approved. Full ICP suitability is not established. |
| 5. Compare predictions | Provisional reference labels and each method's binary decisions. | Calculate confusion counts, precision, recall, F1 and accuracy per split. | Scores below apply to the named method only; review abstention is also reported separately. |

The CSV substitutes for provider-returned candidate records only inside the evaluation harness. LeadFinder's live Hunter discovery, company prioritization and paid contact-tool decisions are not executed or scored by this dataset run. Therefore, these figures are a supporting lead-filter diagnostic, not an LLM lead-finding score. The operational application continues to obtain leads from APIs and reuse saved leads; the dataset stays reserved for evaluation.

Anonymized examples illustrate why a matching industry and country are insufficient for automatic approval. No contact names or email addresses are published. All three examples below lack company size.

| Case | Stored evidence | Filter and score | Actual route |
| --- | --- | --- | --- |
| C01 | Events Services; United Kingdom; Owner | 60/100; matched | review required |
| C02 | Management Consulting; Australia; Sergeant | 35/100; excluded | excluded |
| C03 | Higher Education; United States; President | 25/100; excluded | excluded |

Case C01 is Events Services / United Kingdom / Owner. Industry and region match, giving 60/100. Owner is semantically relevant to the provisional business reference but is not an exact title in the generated role list; size is missing. The system therefore requires review rather than inventing evidence. Cases C02/C03 show explicit country/industry mismatches. Verdict: the narrow filter works on these selected cases, while title normalization and missing data constrain full automatic qualification.

### 5.4 Track A - Scores, confusion matrices and verdict

| Method | Split | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- |
| Industry/region filter | Development | 100% | 100% | 100% | 100% |
| Score threshold | Development | Undefined | 0% | 0% | 80% |
| Automatic approval | Development | Undefined | 0% | 0% | 80% |
| Industry/region filter | Held-out | 100% | 100% | 100% | 100% |
| Score threshold | Held-out | Undefined | 0% | 0% | 70% |
| Automatic approval | Held-out | Undefined | 0% | 0% | 70% |

| Method / split | TP | TN | FP | FN |
| --- | --- | --- | --- | --- |
| Industry/region filter / Development | 2 | 8 | 0 | 0 |
| Score threshold / Development | 0 | 8 | 0 | 2 |
| Automatic approval / Development | 0 | 8 | 0 | 2 |
| Industry/region filter / Held-out | 3 | 7 | 0 | 0 |
| Score threshold / Held-out | 0 | 7 | 0 | 3 |
| Automatic approval / Held-out | 0 | 7 | 0 | 3 |

Precision = TP/(TP+FP); recall = TP/(TP+FN); F1 = 2TP/(2TP+FP+FN); accuracy = (TP+TN)/N. A positive reference is a provisionally suitable contact under the written rubric, not a verified buyer. For the filter, a predicted positive means industry/region match. For score-only, it means score at least 75; for automatic approval, it additionally requires complete/non-uncertain evidence and mandatory matching. Undefined precision is shown as Undefined, not zero or 100%, because no positive approvals were predicted.

Both splits achieve 100% agreement for the narrow industry/region filter on this 20-case diagnostic. Score-only and automatic approval predict no positives: development accuracy is 80%, held-out accuracy 70%, recall/F1 0%, and precision undefined. Because approval abstention is represented as false in that binary comparison, suitable cases sent to human review appear as false negatives. Operational routing is more informative: fifteen exclusions, five review abstentions, zero automatic approvals. All twenty lack company size. The same six metric rows and routing counts are unchanged from the previous recorded run.

Verdict: the supporting filter passes this small diagnostic. Automatic qualification is conservative and has no demonstrated positive coverage on this dataset; it must not be described as a successful 70%-accurate lead-finding agent. Improve semantic title handling and obtain size evidence before claiming stronger automatic qualification. Independent reference review, a larger representative sample and independent human ratings remain outstanding. No dataset score is calculated for outreach, reply drafting, Hunter ranking or the entire multi-agent application.

### 5.5 Track C - Current walkthrough from a dataset match to a response

To show the rest of the flow without spending provider credits or importing CSV contacts, scripts/record-current-evaluation.mjs selects anonymized case C01 after filtering and exercises the current production drafting and classification functions with a controlled product-passage fixture and mocked model outputs. This is a functional replay, not a new live model evaluation. It does not automatically approve the uncertain CSV contact; database campaign tests exercise approval/resume separately. Injected passages mean this replay also does not claim measured vector-retrieval quality.

The supplied passage is the saved product fact: "PipelineDesk records contacts and review history, checks fit against a chosen ICP, and drafts follow-ups grounded in saved product notes.". The real output renderer produces the subject "A quick introduction" and a pending-review draft containing that excerpt with a source citation. The greeting uses Evaluation contact rather than exposing a real CSV contact name. The current code validates the cited excerpt and requires a separate saved approval. No draft was actually sent.

Rendered outreach example from the current controlled replay (mocked excerpt selection; not a live Groq output):

```text
Subject: A quick introduction

Hi Evaluation contact,

I'm reaching out to you in your role as Owner.

From our product notes:
- PipelineDesk records contacts and review history, checks fit against a
chosen ICP, and drafts follow-ups grounded in saved product notes.

Would a short conversation be useful?
```

| Stage | Test input | Observed output | Verdict / metric scope |
| --- | --- | --- | --- |
| OutreachAgent | Anonymized C01 role and the controlled PipelineDesk product passage. | Source-supported introductory draft; pending review. | Parser/citation checks pass with mocked output. Human relevance/personalization score is not measured. |
| ResponseAgent, supported | Does PipelineDesk store contacts and review history? | Clear product_question with verbatim evidence; sourced follow-up pending review. | Intent and source-validation path pass with mocked output; not live classification accuracy. |
| ResponseAgent, unsupported | What is the monthly price of PipelineDesk? | Held draft; Your reply is needed; no invented price. | Safe handoff path passes. The evaluation profile has no pricing source. |
| Human handoff | Owner writes a reply and a correction reason. | human_authored reply saved; prior grounding retained; separate approval needed. | Real PostgreSQL regression passes ownership, idempotency, attribution and approval separation. |
| CRMUpdateAgent | Interested, not-interested and unsubscribe fixtures. | Opportunity/closed/opt-out routes, durable activities and blocked opted-out contact. | Rule checks and database state assertions pass; not conversion or reply-quality accuracy. |

The same current database tests run a full campaign through a product-question handoff, save the owner's reply on the existing run draft, wait for approval and then complete without another model call. Manual tests also reject cross-owner edits, reject injected author/approval fields, prevent contact before approval, preserve previous retrieval evidence and block further contact after opt-out. These observed regressions support current behavior, separate from the historical live demo below.

### 5.6 Track B - Saved live API demonstration, shown separately

This is the previously completed 2 December run using real Groq and Hunter access; it was not rerun or relabelled as current live verification. The evaluation profile and saved ICP are the PipelineDesk example above, but the live candidate batch contains two clearly marked synthetic saved-lead fixtures and one Hunter-returned contact, not the reserved CSV sample. Review approvals were explicitly automated evaluation decisions, not independent human ratings.

| Step / agent | Live action and evidence | Observed outcome | Verdict |
| --- | --- | --- | --- |
| 1. BusinessProfileAgent | Real Groq generation from PipelineDesk business details. | Structured ICP saved; eight industries, three regions and supplied size retained. | Functional generation passed; subjective ICP quality unscored. |
| 2. LeadFinderAgent | Reuse two saved fixtures; one company search plus one contact lookup. | One Hunter contact saved; three selected contacts in the run. | Bounded tool integration passed. No labelled Hunter ranking/recall benchmark. |
| 3. QualifierAgent | Assess returned/saved evidence; pause for one fit review. | Saved evaluation review allows continuation. | Gate/resume demonstrated; approval was not independent ground truth. |
| 4. Retrieval / OutreachAgent | Local MiniLM/pgvector business brief; real Groq drafts. | Three introductions plus one follow-up; five claim excerpts checked against five citations. | Exact-source support passed for checked claims; human draft ratings pending. |
| 5. ResponseAgent | Three prescribed replies: interested, not-interested, unsubscribe. | Each expected branch reached; opted-out contact blocked afterwards. | Prescribed scenario checks passed, not a classification benchmark. |
| 6. CRMUpdateAgent | Persist contact/reply decisions and final run state. | One simulated opportunity, one suppression, four simulated contacts; replay and owner isolation checks pass. | Functional persistence passed; no real delivery or conversion measured. |

The recorded workflow completed in 12 steps with 2 tool calls and 6 per-workflow model calls. The instrumented total of nine attempts includes the separate ICP request and earlier failed local attempts; these counters are not interchangeable. The supported product question retrieved one local passage at cosine similarity approximately 0.655. The unsupported price/guarantee question returned no match. After the original product-context query fix, all four tested drafting queries retrieved passages at similarity 0.900-0.915. Similarity measures ranking, not answer correctness. Zero real messages were sent and zero CSV contacts entered CRM.

Newer product_question classification, manual human reply handoff, bulk saving, overview filters and interrupted-reply recovery are evidenced by current controlled/database tests, not retroactively attributed to the 2 December live run. Independent human draft ratings, a current live-provider replay of those newer behaviors and interactive browser acceptance are still pending. No paid/provider request is required to inspect the saved evidence.

### 5.7 Where scores apply and the overall evaluation verdict

| Agent / component | Measurement location | Current verdict |
| --- | --- | --- |
| BusinessProfileAgent | Saved ICP field/schema/constraint checks; no accuracy/F1 label set. | Functional constraint preservation passed; independent ICP quality pending. |
| LeadFinder supporting filter | Dataset accuracy, precision, recall and F1 for industry/region match, separately by split. | Perfect narrow agreement on a small provisional diagnostic; no Hunter/LLM lead-finder accuracy claim. |
| QualifierAgent | Dataset score-only and automatic-gate metrics, plus explicit review/exclusion coverage. | Conservative: zero automatic positives; missing size and exact-title mismatch need improvement. |
| Product retrieval | Historical local matched/no-match checks and cosine ranking; current mocked/DB source checks. | Sources traceable; no labelled retrieval precision@k or recall@k benchmark. |
| OutreachAgent | Claim/citation checks, approval tests and saved live drafts. | Source-bound behavior demonstrated; no independent quality percentage or 1-5 rating yet. |
| ResponseAgent | Controlled supported/unsupported questions, human handoff and prescribed reply branches. | Current functional checks pass; no independently labelled classification/answer-accuracy score. |
| CRMUpdateAgent | Database assertions for state, idempotency, isolation, opportunity and suppression. | Functional checks pass; no sales-conversion claim. |

The prototype demonstrates an integrated bounded workflow with review and traceable sources. Its strongest measured dataset result is narrow filtering, not complete lead suitability. The conservative qualification gate abstains instead of fabricating facts; this improves safety but produces low automatic coverage in this sample. Functional success, exact-source support and human-perceived answer quality remain distinct. No single aggregate accuracy is reported for the whole multi-agent system.

The twelve-case synthetic harness remains a separate software check: six development and six held-out fixtures each previously gave TP=2, TN=4, FP=0, FN=0. Repeated simple fixture patterns do not establish real-world generalization. Draft ratings use a planned 1-5 human rubric for relevance, personalization, source support, tone and call to action; no independent ratings or live token-cost measurements are recorded. Seven country-specific website samples now separate business-detail ResponseAgent tests, passage retrieval tests and optional fictional pricing sources; they are demonstration inputs, not a dataset-quality benchmark.

### 5.8 Reproduction and remaining review

Appendix A lists the commands for the frozen dataset rerun, current walkthrough and automated checks. Independent reference confirmation, representative size evidence, labelled retrieval/intent benchmarks, human draft ratings and browser acceptance remain pending. A new live-provider replay needs an explicit bounded request; historical live results are retained without spending provider allowance again.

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

### Dataset re-evaluation with private inputs

Use the existing permitted private CSV, labels and saved ICP. These commands run offline, preserve CRM separation and make no live provider request. The walkthrough compares results against the retained historical evaluation.

```text
node --experimental-strip-types scripts/record-real-evaluation.mjs
node --experimental-strip-types scripts/record-current-evaluation.mjs
```
