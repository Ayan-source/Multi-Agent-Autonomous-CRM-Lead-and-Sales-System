# SalesGenie AI — Roadmap

Implementation proceeds sequentially; completed code is checked off separately from pending user/browser/live acceptance in [TASKS.md](TASKS.md). The user has authorized finishing independent work while away. Hunter/Groq are mocked in automated tests; live requests remain explicit. If a required environment command is blocked, provide its exact command and wait. Git commits/pushes remain manual unless specifically requested.

| Phase | Outcome | Current status |
| --- | --- | --- |
| 0. Audit | Proposal requirements and isolated evaluation mapping. | Implemented; raw dataset permission remains unconfirmed. |
| 1. Foundation | Separate Express and React npm apps, validation, errors and health checks. | Implemented and tested. |
| 2. Data, access and CRM | Docker/PostgreSQL, Prisma migrations, sessions, public registration and owned CRM. | Implemented and tested; earlier user/deferred review status remains in TASKS.md. |
| 3. Business and ICP | Multiple profiles, structured model-generated ICP versions and selection. | Implemented; remaining live/browser acceptance pending. |
| 4. Discovery and qualification | Hunter discovery/contacts/verification, fit rules, evidence and review. | Implemented; mocked checks pass; deferred live/browser reviews pending. |
| 5. Retrieval and memory | Versioned product sources, local MiniLM indexing, pgvector search and grounding. | Implemented; cached-model readiness previously verified; browser acceptance pending. |
| 6. Workflow orchestration | Shared state, validated tools, persistent checkpoints, worker and owned run APIs/UI. | Implemented; graph/restart/database checks pass. |
| 7. Outreach and replies | Sourced drafts, saved approval, simulated contact/replies, opt-out and CRM updates. | Implemented; full-flow mocked PostgreSQL checks pass. |
| 8. Dashboard and design | Activity timeline, real summary counts and approved Studio React design with both themes. | Implemented; production build and 26 server-render checks pass; browser review pending. |
| 9. Evaluation and delivery | Offline metrics/rubric, security review, CI, repeatable demo, report and PowerPoint. | Provisional real-data diagnostic, completed live workflow and English deliverables recorded; independent labels/ratings, browser/Office review and hosted CI confirmation pending. |
| 10. Campaign autonomy | Saved-lead assessment, automatic research saving, source preparation, automatic handoffs, grounded response drafts and campaign activity. | Implemented; mocked checks pass. New campaign browser/live-provider acceptance remains pending at A07/A08/A09/A10. |

**Verified checkpoint:** The campaign integration suite includes 30 isolated database tests; frontend production build and 13 screens rendered in two themes pass. Regular-test and deliverable evidence is recorded in `docs/deliverables/verification.json`. No live Hunter/Groq calls were made during this work.

**Remaining human checkpoints:** confirm permitted dataset use; independently label and measure real held-out contacts; rate drafts; seed a registered demo account; rehearse browser/keyboard/mobile and optional live model behavior; review Word/PowerPoint formatting; confirm GitHub Actions after pushing; confirm whether the course needs hosting. These are not checked off by automated tests.

**Deliverables:** [Project report](PROJECT_REPORT.md), editable DOCX and 20-slide PPTX with PDF copies in `docs/deliverables/`, [evaluation method](EVALUATION.md), [demo guide](DEMO.md), [security review](SECURITY.md), and [deliverables plan](DELIVERABLES.md). The temporary design-preview folder was removed; the approved guide remains `docs/DESIGN_GUIDE.md`.
