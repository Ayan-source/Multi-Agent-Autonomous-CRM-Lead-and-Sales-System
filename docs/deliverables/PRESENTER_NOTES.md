# Presenter notes

## 1. SalesGenie AI

Introduce the project as a working application rather than a chatbot. Explain that autonomy is bounded by saved evidence, validated tools and human review. Do not describe simulated opportunities as actual sales. Add any course-required presenter details before submission.

## 2. Problem statement

Use a small-shop inventory example. Explain the need to know the target industry, region, company size and decision-maker role before drafting. Avoid claiming measured time savings or commercial results.

## 3. Project objectives

Point out that workflow routing and side effects belong to the backend. A language model supplies structured suggestions within that boundary. The project demonstrates agentic behavior without giving the model unrestricted control.

## 4. End-to-end workflow

Start one automatic campaign after selecting an ICP. The LeadFinderAgent can reuse suitable evidence or choose Hunter tools and save returned records. Qualification, knowledge preparation, drafting and CRM handoffs follow automatically. Save fit/draft/reply decisions where required; the worker continues without routine Resume clicks. Contact remains simulated. The primary Find leads action reserves up to two saved-lead slots and one Hunter-contact slot, with one company search and one contact lookup at most. Contacts are saved and displayed without manual import.

## 5. System architecture

The frontend calls Express through the local Vite proxy. Routes register endpoints, controllers handle HTTP and services own business logic and Prisma queries. Hunter and Groq are backend adapters. PostgreSQL is the database; pgvector is its vector extension, not a second database server.

## 6. Specialized agent responsibilities

These names describe specialized responsibilities and graph/service boundaries. They are not six independently trained models. Business-profile generation happens through the ICP service; the workflow consumes the selected stored ICP. Some nodes are deterministic. Automatic saving belongs to LeadFinderAgent only; the other responsibilities handle qualification, product context, drafts, replies and CRM. They share LangGraph state and validated service boundaries.

## 7. LLM, backend and human roles

Explain why the LLM does not write directly to the database. Its structured output is validated by backend code before persistence. It cannot override deterministic scores, invent missing company facts or grant itself external-research permission.

## 8. External tools and API integration

Distinguish Hunter from a generic search engine. Mention the application daily/monthly limits separately from Hunter account credits. All automated verification uses mocked providers; do not initiate a live search during this presentation unless you deliberately choose to spend the allowance.

## 9. Retrieval-augmented generation

A product document is divided into chunks, embedded locally and searched for relevant passages. The LLM sees retrieved context, then its claim references are checked. The pinned q8 model weights are about 23 MB; runtime and additional cache files take more space. Missing support holds the draft. Automatic drafting creates a traceable business brief from the owner's description/notes and indexes current sources locally. Follow-up retrieval uses the saved reply question; unsupported answers remain held.

## 10. Explainable lead qualification

High Fit begins at 75 and Medium Fit at 40. Mandatory industry or region mismatches exclude. Unknown evidence and borderline thresholds can require review even when a numeric score looks promising. Company size uses range containment. Changing facts invalidates earlier decisions.

## 11. Persistent workflow and recovery

Explain the difference between relational records and graph checkpoints. Resume does not itself approve a review. Replay and idempotency protections avoid duplicating a logical action; recovery tests use actual PostgreSQL with mocked external providers. Automatic campaigns continue after saved reviews and replies. The worker never invents approval. One reviewed follow-up batch completes the prototype; exhausted lookup allowance uses saved evidence and a visible decision summary.

## 12. Security and user control

The prototype stores no session token in localStorage. Production would require HTTPS, deployment configuration, shared rate limiting and retention/deletion planning. This is a local project review, not a penetration-test certification. Owners can confirm deletion from list/details; related CRM rows are removed while existing opt-out hashes survive.

## 13. Automated verification results

These are observed software checks, not live sales-quality metrics. See verification.json for the database suite and commands. The UI checks render actual React screens but do not simulate a complete browser session. Hunter/Groq are mocked. The GitHub workflow is added; its hosted run still needs confirmation after push.

## 14. Evaluation methodology

The supplied CSV remains outside the CRM. Its Windows-1252 source copy and source hash were preserved. A purposive twenty-record sample was annotated before production predictions. The labels are provisional assistant references, not independent human ground truth; no population-accuracy claim is justified.

## 15. Measured CSV results and review coverage

The mandatory industry/region filter agrees with the provisional references: development TP2/TN8 and held-out TP3/TN7, with zero FP/FN. This is a narrow retrieval check on a purposive sample. Score-only and automatic-approval decisions predict no positives: development accuracy .80 and held-out .70; both have recall/F1 zero and precision undefined. All twenty lack company size, and exact role matching misses semantic title variants. The routing result is fifteen exclusions plus five review abstentions, not five definitive rejections. Offline measurement made zero provider requests and zero CRM writes. Groq ICP generation and the separate saved functional demo must be reported separately.

## 16. Completed agent workflow evidence

The saved primary-account workflow completed using real Groq and bounded Hunter access. It generated three initial drafts and one grounded follow-up, recorded four simulated contact activities, classified three prescribed clear replies, created one simulated opportunity and persisted one opt-out. Post-run verification checked five claim excerpts against five citations in owned sources, blocked another opted-out simulation, and confirmed a completed run cannot replay. Two account logins and owner isolation passed. The six workflow model calls exclude separate ICP generation and failed earlier local attempts; the instrumented total was nine attempts, including those earlier failures. Approvals were explicitly labelled automated evaluation reviews, not independent human ratings. No real outbound messages were sent; no CSV contacts were imported into CRM.

## 17. Demonstration sequence

Use docs/DEMO.md. The saved-lead, fit-only run needs no provider request. Generating a draft requires explicit Groq configuration and permission. Do not enable Hunter research casually. Repeat an interested reply and inspect one opportunity, then demonstrate opt-out on a suitable separate path. Reseeding preserves previous progress.

## 18. Limitations and future work

Separate implementation readiness from acceptance and measurement. No email/SMS delivery, conversion uplift or production readiness has been demonstrated. The current setup is a local course demo; ask the course evaluator whether hosting is required.

## 19. Conclusion

Close by connecting the contribution to the original objective: this is a multi-step, persistent, tool-using application rather than only text generation. Refer to the implementation report for verified evidence and pending evaluation. Main references: LangGraph JavaScript docs; Lewis et al. 2020 RAG; Reimers and Gurevych 2019 Sentence-BERT; pgvector documentation.

## 20. References

Primary references: https://docs.langchain.com/oss/javascript/langgraph/overview ; https://arxiv.org/abs/2005.11401 ; https://aclanthology.org/D19-1410/ ; https://github.com/pgvector/pgvector . Project-specific behavior is evidenced by the repository source and verification ledger.
