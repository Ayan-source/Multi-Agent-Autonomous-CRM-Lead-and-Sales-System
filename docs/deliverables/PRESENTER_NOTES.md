# Presenter notes

## 1. SalesGenie AI

Introduce the project as a working application rather than a chatbot. Explain that autonomy is bounded by saved evidence, validated tools and human review. Do not describe simulated opportunities as actual sales. Add any course-required presenter details before submission.

## 2. Problem statement

Use a small-shop inventory example. Explain the need to know the target industry, region, company size and decision-maker role before drafting. Avoid claiming measured time savings or commercial results.

## 3. Project objectives

Point out that workflow routing and side effects belong to the backend. A language model supplies structured suggestions within that boundary. The project demonstrates agentic behavior without giving the model unrestricted control.

## 4. End-to-end workflow

Select a business profile and ICP, then start an automatic campaign with explicit research/outreach options. The backend inspects suitable saved leads first. Discover can return up to 100 companies; the user chooses a one-to-five-company contact lookup ceiling. The model selects eligible company IDs, the backend enforces limits, and valid contacts are saved automatically. Only up to three contacts are selected for the downstream qualification/outreach batch. Human fit and draft decisions remain separate. Contact and replies are simulated.

## 5. System architecture

The frontend calls Express through the local Vite proxy. Routes register endpoints, controllers handle HTTP and services own business logic and Prisma queries. Hunter and Groq are backend adapters. PostgreSQL is the database; pgvector is its vector extension, not a second database server.

## 6. Specialized agent responsibilities

These names describe specialized responsibilities and graph/service boundaries. They are not six independently trained models. Business-profile generation happens through the ICP service; the workflow consumes the selected stored ICP. Some nodes are deterministic. Automatic saving belongs to LeadFinderAgent only; the other responsibilities handle qualification, product context, drafts, replies and CRM. They share LangGraph state and validated service boundaries.

## 7. LLM, backend and human roles

Explain why the LLM does not write directly to the database. Its structured output is validated by backend code before persistence. It cannot override deterministic scores, invent missing company facts or grant itself external-research permission.

## 8. External tools and API integration

Company discovery uses the selected ICP query and is separate from finding contact emails. Domain Search receives the company domain. Hunter documents one Search credit per one-to-ten returned addresses per domain on Data Plan APIs; actual billing/access and query allowances remain account-specific. There is no application daily/monthly Discover cap now; basic rate/concurrency protection remains. Contact and verification app counters are not Hunter balance readings. See Hunter API V2 and Data Plan documentation, accessed 3 December 2026.

## 9. Discovery and contact lookup budgets

Company suggestions can be explored without search-credit charges, subject to Hunter access, rate and query allowances. The backend has already scanned saved leads; when companies exist, the model selects a contact target or finishes, rather than repeatedly discovering or scanning. Backend code validates owned company IDs, freshness, duplicate attempts and the saved company ceiling. It saves eligible contacts and enforces separate paid contact/verification attempt caps. A company name/domain does not prove current operating status, size, industry or buying intent. No company-status research source is connected; closure detection is pending.

## 10. Retrieval-augmented generation

Both manual Generate draft and automatic campaigns prepare a versioned Business profile brief from the saved business description and notes. Duplicate entry in Product knowledge is unnecessary; additional documents are optional. The pinned local MiniLM embeds chunks into pgvector. Retrieval uses the selected profile and the reply or outreach question. An ICP defines the customer target; it is not a substitute for product facts. Multiple ICP versions for a profile share its product sources.

## 11. Product context visible beside each draft

Manual and automatic drafting now share business-brief preparation. New drafts save the actual retrieval snapshot in owner-scoped grounding JSON: source profile/ICP, product description, question, available embedding metadata, passage text, versions, document/chunk references and similarity. The same card displays evidence for ResponseAgent follow-ups. Source text is escaped, and later source edits preserve historical snapshots while marking stale drafts. The view supports inspection, not independent proof of product truth or answer quality. Older drafts without saved retrieval evidence are labelled as such and need explicit new generation to record a new snapshot.

## 12. Explainable lead qualification

High Fit begins at 75 and Medium Fit at 40. Mandatory industry or region mismatches exclude. Unknown evidence and borderline thresholds can require review even when a numeric score looks promising. Company size uses range containment. Changing facts invalidates earlier decisions.

## 13. Persistent workflow and recovery

The selected-lead ceiling controls the qualification/outreach batch; additional valid imported contacts remain in Leads. The user company-lookup ceiling is one to five and also counts cached company lookups. Paid contact attempt caps are separate. Provider failures are not retried automatically; safe summaries distinguish model rate limits/timeouts and invalid decisions. When contact allowance is exhausted, fresh owned cache reads can still work; otherwise research stops before another model/provider call. Historic live-demo consumption is measured separately from current execution ceilings.

## 14. Security and user control

The prototype stores no session token in localStorage. Production would require HTTPS, deployment configuration, shared rate limiting and retention/deletion planning. This is a local project review, not a penetration-test certification. Owners can confirm deletion from list/details; related CRM rows are removed while existing opt-out hashes survive.

## 15. Automated verification results

These are observed software checks, not live sales-quality metrics. See verification.json for the database suite and commands. The UI checks render actual React screens but do not simulate a complete browser session. Hunter/Groq are mocked. The GitHub workflow is added; its hosted run still needs confirmation after push.

## 16. Evaluation methodology

The supplied CSV remains outside the CRM. Its Windows-1252 source copy and source hash were preserved. A purposive twenty-record sample was annotated before production predictions. The labels are provisional assistant references, not independent human ground truth; no population-accuracy claim is justified.

## 17. Measured CSV results and review coverage

The mandatory industry/region filter agrees with the provisional references: development TP2/TN8 and held-out TP3/TN7, with zero FP/FN. This is a narrow retrieval check on a purposive sample. Score-only and automatic-approval decisions predict no positives: development accuracy .80 and held-out .70; both have recall/F1 zero and precision undefined. All twenty lack company size, and exact role matching misses semantic title variants. The routing result is fifteen exclusions plus five review abstentions, not five definitive rejections. Offline measurement made zero provider requests and zero CRM writes. Groq ICP generation and the separate saved functional demo must be reported separately.

## 18. Completed agent workflow evidence

The saved primary-account workflow completed using real Groq and bounded Hunter access. It generated three initial drafts and one grounded follow-up, recorded four simulated contact activities, classified three prescribed clear replies, created one simulated opportunity and persisted one opt-out. Post-run verification checked five claim excerpts against five citations in owned sources, blocked another opted-out simulation, and confirmed a completed run cannot replay. Two account logins and owner isolation passed. The six workflow model calls exclude separate ICP generation and failed earlier local attempts; the instrumented total was nine attempts, including those earlier failures. Approvals were explicitly labelled automated evaluation reviews, not independent human ratings. No real outbound messages were sent; no CSV contacts were imported into CRM.

## 19. Demonstration sequence

Use a profile from samplebusiness.md, select its ICP and set the company ceiling. Find leads alone discovers/saves/qualifies contacts; enable Prepare sourced outreach drafts for the full campaign. Resolve fit reviews, inspect a sourced draft and Product context used, approve it and record simulated contact. Enter a product-specific simulated reply, inspect the grounded follow-up and its source snapshot, then review CRM activity. All seven samples have country-specific targets and expected supported/unsupported answers; these are test prompts, not a measured accuracy benchmark.

## 20. Limitations and future work

Separate implementation readiness from acceptance and measurement. No email/SMS delivery, conversion uplift or production readiness has been demonstrated. The current setup is a local course demo; ask the course evaluator whether hosting is required.

## 21. Conclusion

Close by connecting the contribution to the original objective: this is a multi-step, persistent, tool-using application rather than only text generation. Refer to the implementation report for verified evidence and pending evaluation. Main references: LangGraph JavaScript docs; Lewis et al. 2020 RAG; Reimers and Gurevych 2019 Sentence-BERT; pgvector documentation.

## 22. References

Primary references: https://docs.langchain.com/oss/javascript/langgraph/overview ; https://arxiv.org/abs/2005.11401 ; https://aclanthology.org/D19-1410/ ; https://github.com/pgvector/pgvector ; https://hunter.io/api-documentation/v2 ; https://help.hunter.io/en/articles/12149400-hunter-api-for-data-plans . Project-specific behavior is evidenced by the repository source and verification ledger.
