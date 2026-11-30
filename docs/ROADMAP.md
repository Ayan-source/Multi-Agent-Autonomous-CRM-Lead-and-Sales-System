# SalesGenie AI — Roadmap

This page tracks phases and status. [TASKS.md](TASKS.md) contains the small, independently verifiable tasks in each phase. Complete one task, test it, update `progress.md`, then wait for approval before starting the next. Later tasks can be revised when the dataset and development environment are known.

Commit after every mini task. After a successful commit and user review, remind the user to push manually; repeat that reminder at each phase checkpoint. A failed commit must be resolved before calling the changes ready to push.

**Reviewed development order:** F04 -> F05 -> C02 (React frontend and visual foundation) -> DB01 (Docker database) -> D03-D05 -> DB02 (isolated database tests) -> authentication routes with UI01-UI03 -> OWN01/REG01/UIREG01 (user isolation and public signup) -> protected lead routes with UI04-UI07 -> phases 3-9. Add profile/ICP screens in phase 3, candidate/qualification/review screens in phase 4, a RAG preview in phase 5, workflow controls in phase 6, and draft/reply screens in phase 7. Phase 8 adds the final dashboard, activity timeline, and visual polish. Every UI task has an explicit user browser test in TASKS.md. Express and React keep their normal npm workflow. LangGraph gains outreach, response, and CRM nodes in O06-O08. GitHub automated checks are E04.

| Phase | Outcome | Status | Key dependency |
| --- | --- | --- | --- |
| 0. Audit | Inspect proposals and evaluation dataset, and define its evaluation mapper. | Complete | Dataset license still unconfirmed |
| 1. Foundation | Runnable API, React shell, basic visual styles, and development checks. | Complete | C02 committed |
| 2. Data, access, and CRM API | Docker PostgreSQL, isolated tests, registration/login/logout screens and user-owned lead CRUD screens. | In progress | Docker engine for DB01 verification |
| 3. Business profile and ICP | Accept profile and generate validated ICP. | Planned | CRM foundation and LLM access |
| 4. Discovery and qualification | Fetch companies and contacts through Hunter, explain fit, and flag uncertainty. | Planned | Hunter API key/access and ICP |
| 5. Retrieval and memory | Retrieve relevant business facts for grounded generation. | Planned | Business documents, embeddings, pgvector |
| 6. Workflow orchestration | Connect steps with shared state and review routing. | Planned | Tested individual steps |
| 7. Outreach and replies | Draft messages, simulate responses, enforce opt-outs. | Planned | Qualification, retrieval, review flow |
| 8. Dashboard and polish | Add activity timeline, summary dashboard, and polish the screens built earlier. | Planned | Existing feature screens, CRM records, and workflow events |
| 9. Evaluation and final demo | Measure quality, reliability, cost, and baseline results; rehearse a reproducible demo and decide deployment. | Planned | Working end-to-end flow |

**Registration update:** Public self-registration is mandatory. OWN01 adds per-user lead ownership, REG01 adds the registration API, and UIREG01 adds the signup screen. User-confirmed login/logout checks are complete; new signup and ownership verification remains pending.

**Current milestone:** User verified Docker/database setup, the integration suite, and login/session/logout flows. Public signup and per-user lead ownership are implemented, with migration, new integration tests, and browser review pending. ICP work is parked at I05 review; external API credentials are still needed for live provider checks.
