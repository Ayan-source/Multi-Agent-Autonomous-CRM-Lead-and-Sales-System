# SalesGenie presentation notes

## 1. SalesGenie AI

Introduce the project as a working application rather than a chatbot. Explain that autonomy is bounded by saved evidence, validated tools and human review. Do not describe simulated opportunities as actual sales. Add any course-required presenter details before submission.

## 2. An introduction needs context.

Use a small-shop inventory example. Explain the need to know the target industry, region, company size and decision-maker role before drafting. Avoid claiming measured time savings or commercial results.

## 3. Useful autonomy. Visible decisions.

Point out that workflow routing and side effects belong to the backend. A language model supplies structured suggestions within that boundary. The project demonstrates agentic behavior without giving the model unrestricted control.

## 4. From business to next action.

Walk through the five blocks. A user may manage multiple business profiles for different products. A proposed ICP is stored as a version and selected before downstream work. Both fit and draft reviews are separate checkpoints.

## 5. A familiar web app, with agents.

The frontend calls Express through the local Vite proxy. Routes register endpoints, controllers handle HTTP and services own business logic and Prisma queries. Hunter and Groq are backend adapters. PostgreSQL is the database; pgvector is its vector extension, not a second database server.

## 6. Six roles. One coordinated workflow.

These names describe specialized responsibilities and graph/service boundaries. They are not six independently trained models. Business-profile generation happens through the ICP service; the workflow consumes the selected stored ICP. Some nodes are deterministic.

## 7. The model proposes. Services enforce.

Explain why the LLM does not write directly to the database. Its structured output is validated by backend code before persistence. It cannot override deterministic scores, invent missing company facts or grant itself external-research permission.

## 8. Hunter finds evidence. Tools bound access.

Distinguish Hunter from a generic search engine. Mention the application daily/monthly limits separately from Hunter account credits. All automated verification uses mocked providers; do not initiate a live search during this presentation unless you deliberately choose to spend the allowance.

## 9. Product facts beside every draft.

A product document is divided into chunks, embedded locally and searched for relevant passages. The LLM sees retrieved context, then its claim references are checked. The pinned q8 model weights are about 23 MB; runtime and additional cache files take more space. Missing support holds the draft.

## 10. A score is evidence, not buying intent.

High Fit begins at 75 and Medium Fit at 40. Mandatory industry or region mismatches exclude. Unknown evidence and borderline thresholds can require review even when a numeric score looks promising. Company size uses range containment. Changing facts invalidates earlier decisions.

## 11. Pause, review, resume.

Explain the difference between relational records and graph checkpoints. Resume does not itself approve a review. Replay and idempotency protections avoid duplicating a logical action; recovery tests use actual PostgreSQL with mocked external providers.

## 12. Private workspaces. Explicit actions.

The prototype stores no session token in localStorage. Production would require HTTPS, deployment configuration, shared rate limiting and retention/deletion planning. This is a local project review, not a penetration-test certification.

## 13. Test behavior before claiming quality.

These are observed software checks, not live sales-quality metrics. See verification.json for the database suite and commands. The UI checks render actual React screens but do not simulate a complete browser session. Hunter/Groq are mocked. The GitHub workflow is added; its hosted run still needs confirmation after push.

## 14. Keep measurement honest.

The synthetic harness has repeated simple scenario patterns and does not measure real-world generalization. Its perfect fixture result must never be presented as 100% lead accuracy. Real held-out metrics, human ratings, live duration and provider cost remain pending.

## 15. Follow one lead. Inspect every decision.

Use docs/DEMO.md. The saved-lead, fit-only run needs no provider request. Generating a draft requires explicit Groq configuration and permission. Do not enable Hunter research casually. Repeat an interested reply and inspect one opportunity, then demonstrate opt-out on a suitable separate path. Reseeding preserves previous progress.

## 16. What remains to be demonstrated.

Separate implementation readiness from acceptance and measurement. No email/SMS delivery, conversion uplift or production readiness has been demonstrated. The current setup is a local course demo; ask the course evaluator whether hosting is required.

## 17. A workflow you can inspect.

Close by connecting the contribution to the original objective: this is a multi-step, persistent, tool-using application rather than only text generation. Refer to the implementation report for verified evidence and pending evaluation. Main references: LangGraph JavaScript docs; Lewis et al. 2020 RAG; Reimers and Gurevych 2019 Sentence-BERT; pgvector documentation.
