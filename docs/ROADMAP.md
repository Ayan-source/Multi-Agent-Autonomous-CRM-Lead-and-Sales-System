# SalesGenie AI — Roadmap

This page tracks phases and status. [TASKS.md](TASKS.md) contains small, independently verifiable tasks. The user deferred browser reviews and authorized sequential implementation while away. Run automated checks, cross off completed implementation, and leave unperformed reviews and blocked commands pending. Continue independent work when a dependency is blocked.

Git operations and GitHub commands are deferred until the user asks. If another required command is blocked, stop and give the user the exact command before continuing dependent work. No live Hunter/Groq requests are made during agent tests; use mocked providers.

**Reviewed development order:** F04 -> F05 -> C02 (React frontend and visual foundation) -> DB01 (Docker database) -> D03-D05 -> DB02 (isolated database tests) -> authentication routes with UI01-UI03 -> OWN01/REG01/UIREG01 (user isolation and public signup) -> protected lead routes with UI04-UI07 -> phases 3-9. Add profile/ICP screens in phase 3, candidate/qualification/review screens in phase 4, a RAG preview in phase 5, workflow controls in phase 6, and draft/reply screens in phase 7. Phase 8 adds the final dashboard, activity timeline, and visual polish. Every UI task has an explicit user browser test in TASKS.md. Express and React keep their normal npm workflow. LangGraph gains outreach, response, and CRM nodes in O06-O08. GitHub automated checks are E04.

| Phase | Outcome | Status | Key dependency |
| --- | --- | --- | --- |
| 0. Audit | Inspect proposals and evaluation dataset, and define its evaluation mapper. | Complete | Dataset license still unconfirmed |
| 1. Foundation | Runnable API, React shell, basic visual styles, and development checks. | Complete | C02 committed |
| 2. Data, access, and CRM API | Docker PostgreSQL, isolated tests, registration/login/logout screens and user-owned lead CRUD screens. | In progress | Docker engine for DB01 verification |
| 3. Business profile and ICP | Accept profile and generate validated ICP. | Implemented; remaining checks in TASKS.md | CRM foundation and configured Groq access |
| 4. Discovery and qualification | Fetch companies/contacts, compare fit, save qualifications and resolve uncertainty. | EX01-EX04 and L01-L06 code/checks pass; UI10-UI12 browser reviews pending | Deferred user review |
| 5. Retrieval and memory | Retrieve relevant business facts for grounded generation. | R01-R03 complete; preparation UI browser review pending | R04 semantic retrieval and UI13 search are next |
| 6. Workflow orchestration | Connect steps with shared state and review routing. | Planned | Tested individual steps |
| 7. Outreach and replies | Draft messages, simulate responses, enforce opt-outs. | Planned | Qualification, retrieval, review flow |
| 8. Dashboard and polish | Add activity timeline, summary dashboard, and polish the screens built earlier. | Planned | Existing feature screens, CRM records, and workflow events |
| 9. Evaluation and final demo | Measure quality, reliability, cost, and baseline results; rehearse a reproducible demo and decide deployment. | Planned | Working end-to-end flow |

**Registration update:** Public self-registration is mandatory. OWN01 adds per-user lead ownership, REG01 adds the registration API, and UIREG01 adds the signup screen. User-confirmed login/logout checks are complete; new signup and ownership verification remains pending.

**Current milestone:** Matching/scoring, qualifications/reviews, versioned product sources/passages, and the local embedding adapter/vector-indexing API/UI are implemented. All 89 regular tests, 22 database tests, and the frontend build pass; tests use fake providers/embeddings. Transformers.js installation is verified. The revised model download completed successfully; the agent verified real cached offline embeddings with 384-dimensional output. R03 is checked off; UI13b browser review remains pending. Semantic retrieval and LangGraph remain future tasks. Browser reviews and Git stay deferred.
