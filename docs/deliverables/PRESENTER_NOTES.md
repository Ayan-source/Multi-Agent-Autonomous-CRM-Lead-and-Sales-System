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

BusinessProfileAgent proposes structured customer criteria; LeadFinder chooses allowed research under backend limits; Qualifier uses deterministic scoring and human exception review. OutreachAgent retrieves owned product context and selects exact supported excerpts. ResponseAgent resolves clear intent with validated evidence, prepares a sourced follow-up or offers a human writing form when unsupported. Human-authored replies preserve attribution and require separate approval; they are not labelled AI-verified. CRMUpdateAgent persists validated outcomes without an LLM. Fit can now be reviewed on lead details; overview cards open matched queues and bulk company saving uses saved evidence.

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

The report follows business details, saved ICP, candidate matching, qualification, outreach, replies and CRM. Dataset accuracy/precision/recall/F1 apply to the specified filter and qualification decisions only. Live-provider success, current controlled checks and independent quality ratings are separate evidence. New real provider requests were not made for this revision.

## 17. Dataset evaluation: business input

Step 1. Use the actual evaluation profile, not the later single-country website sample. PipelineDesk is a fictional sales workspace. Its saved description says it stores business contacts, compares them to an ICP, tracks review decisions and drafts source-cited follow-ups. Product facts do not specify pricing or guaranteed outcomes. The eight target industries are Events Services, Marketing And Advertising, Accounting, Design, Information Technology And Services, Computer Software, Management Consulting and Staffing And Recruiting. This defines the provisional reference rubric; it does not establish real demand.

## 18. Dataset evaluation: saved ICP

Step 2. The real Groq ICP was generated in the saved 2 December demonstration. The current offline evaluation loads its full saved JSON, including seven proposed roles, rationale and unknowns, and checks schema/business constraints. The report reproduces the target and role fields. Suggested titles are not verified job titles: Owner and other semantically suitable dataset titles need not match this list exactly. No accuracy/F1 score is assigned to ICP generation.

## 19. Dataset evaluation: worked lead cases

Step 3. CSV candidates are mapped only inside the evaluation harness. These anonymized cases come from the frozen sample; no names or emails are published. C01 has matching industry/region but unknown size and a semantically relevant Owner title not in the exact generated role list, so its score is 60 and it needs review. C02 has a country mismatch; C03 has an industry mismatch. Do not claim all discovered leads meet the complete ICP. Production lead discovery still uses Hunter and saved CRM data; no CSV records enter CRM.

## 20. Dataset scores and confusion counts

Step 4. These are current rerun results, unchanged from the retained previous run, for the same 20 purposively selected records and provisional assistant references. Dev and held-out each contain ten records. TP/TN/FP/FN mean true positive, true negative, false positive and false negative. P is TP/(TP+FP), R is TP/(TP+FN), F1 is 2TP/(2TP+FP+FN), accuracy is (TP+TN)/N. N/A precision means no positive predictions. Filter is mandatory industry/region matching only, not Hunter company ranking or LLM tool-choice accuracy. Score and approval are qualification ablations. Withheld approval counts as false in the binary comparison; operationally all five matching records are review abstentions, not definitive unsuitable-lead verdicts.

## 21. Dataset verdict: matching versus approval

The current rerun preserves the source hash and old results. The CSV has 763 source records, including 98 missing industry values, but only twenty frozen diagnostic cases are scored. Five assistant-labelled positives and fifteen negatives are not independently confirmed. Filter precision/recall/F1/accuracy are all 100% in each split. Score-only and automatic approval have no positives, recall/F1 zero and undefined precision; accuracy 80% dev and 70% held-out reflects mostly negative cases, not successful autonomous lead finding. Improve semantic role handling and obtain size evidence before stronger claims. Independent labels and a representative sample remain pending.

## 22. Current replay: outreach and response

This is Track C, separate from live APIs. The replay uses anonymized facts from matching CSV case C01 and injects the actual PipelineDesk product-fact text as a controlled passage. Four mocked generation/classification outputs exercise current production parsers. Initial subject: A quick introduction. Supported reply: Does PipelineDesk store contacts and review history? Unsupported reply: What is the monthly price of PipelineDesk? Both usable drafts await approval; the unsupported one is held. This replay does not run vector retrieval, live model inference or automatic approval of the uncertain CSV lead. Full database tests separately exercise saved fit decisions and graph continuation. Functional source checks are not a human relevance score.

## 23. Current replay: a supported reply example

The current replay saves the full rendered draft in docs/evaluation/current-walkthrough.json. The excerpt here is a substring of its cited source sentence. Actual renderer subject: Following up on your reply. It greets Evaluation contact, thanks them for their reply, shows the selected exact source excerpt and asks whether a short conversation would be useful. This is a controlled production-code replay with mocked model output and an injected passage, not a live Groq generation or independent semantic-quality rating. The report shows a complete rendered introduction and the step-by-step follow-up outcomes. Unsupported pricing goes to handoff rather than inventing an amount.

## 24. Current ResponseAgent: answer or handoff

The latest behavior distinguishes intent classification from the customer-facing answer. Clear model intent requires certainty and verbatim reply evidence; ambiguous replies remain human intent review. A product question is not buying interest. Unsupported answers show a handoff; the owner writes a reply and explains the correction. The backend saves human_authored, preserves prior grounding and does not claim AI verification of the human text. Saving calls no model and does not approve or send. Separate approval is required. Full campaign regression proves the same draft ID can resume after human approval. Source/fit freshness, ownership, latest reply and suppression still apply. Reload is read-only; interrupted manual attempts have explicit idempotent retry. These are current mocked/database results, not retroactive claims about the earlier live demo.

## 25. Live API demo: business to contact

Track B is the saved 2 December functional demonstration, not a new run. It uses the same fictional business target but different leads from the CSV diagnostic: two clearly labelled saved fixtures and one real Hunter-returned contact. No dataset contact was imported. BusinessProfileAgent uses real Groq; LeadFinder invokes bounded real Hunter research. The fit-review decision was explicitly automated evaluation review, not independent human ground truth. This proves integration and review pause/resume, not Hunter lead precision or recall.

## 26. Live API demo: drafts, replies and CRM

Saved historical evidence: actual Groq drafts, local MiniLM/pgvector passages and explicit simulated contact activities. Source checking verified all five claim excerpts against their citations; this is a source-support check, not independent semantic or human-quality accuracy. Supported local product retrieval similarity was .655; unknown price/guarantee returned no match. Four product-context drafting queries matched after the earlier query fix (.900-.915). Three prescribed replies led to expected outcomes, one opportunity and one suppression. Four simulated contacts, replay prevention and owner isolation were recorded. Nine instrumented model attempts include separate ICP and earlier failed attempts; the per-workflow count is six. Approvals were automated evaluation reviews. New human-handoff behavior was tested separately with mocked providers and must not be attributed to this saved live run.

## 27. Measurement scope and final verdict

Where are scores calculated? evaluateFit and classificationMetrics calculate the dataset filter/score/gate metrics separately by split. ICP schema checks have no independent quality label set. RAG has matched/no-match examples and similarity, not labelled precision@k or recall@k. Drafts have citation and approval checks but no independent 1-5 human ratings. Reply scenarios and CRM persistence have pass/fail assertions, not a representative classification or conversion benchmark. No whole-system accuracy is claimed. The main limitation exposed by the dataset is missing size evidence and strict exact-title matching. Required future work: independent labels, representative samples, human ratings and interactive browser review.

## 28. Demonstration sequence

Use a profile from samplebusiness.md, select its ICP and set the company ceiling. Find leads alone discovers/saves/qualifies contacts; enable Prepare sourced outreach drafts for the full campaign. Resolve fit reviews, inspect a sourced draft and Product context used, approve it and record simulated contact. Enter a product-specific simulated reply, inspect the grounded follow-up and its source snapshot, then review CRM activity. All seven samples have country-specific targets and expected supported/unsupported answers; these are test prompts, not a measured accuracy benchmark.

## 29. Limitations and future work

Separate implementation readiness from acceptance and measurement. No email/SMS delivery, conversion uplift or production readiness has been demonstrated. The current setup is a local course demo; ask the course evaluator whether hosting is required.

## 30. Conclusion

Close by connecting the contribution to the original objective: this is a multi-step, persistent, tool-using application rather than only text generation. Refer to the implementation report for verified evidence and pending evaluation. Main references: LangGraph JavaScript docs; Lewis et al. 2020 RAG; Reimers and Gurevych 2019 Sentence-BERT; pgvector documentation.

## 31. References

Primary references: https://docs.langchain.com/oss/javascript/langgraph/overview ; https://arxiv.org/abs/2005.11401 ; https://aclanthology.org/D19-1410/ ; https://github.com/pgvector/pgvector ; https://hunter.io/api-documentation/v2 ; https://help.hunter.io/en/articles/12149400-hunter-api-for-data-plans . Project-specific behavior is evidenced by the repository source and verification ledger.
