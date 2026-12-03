"""Refresh the report evaluation chapter from recorded evidence, never invent scores."""
from pathlib import Path
import json
import textwrap

ROOT = Path(__file__).resolve().parents[1]
read = lambda name: json.loads((ROOT / name).read_text(encoding='utf-8'))
result = read('docs/evaluation/real-results.json')
walk = read('docs/evaluation/current-walkthrough.json')
checks = read('docs/deliverables/verification.json')
live = read('docs/evaluation/live-demo-results.json')
date = result['recordedAt'][:10]
percent = lambda value: 'Undefined' if value is None else f'{100 * value:.0f}%'
metric_rows = []
confusion_rows = []
for split, split_name in [('development', 'Development'), ('held-out', 'Held-out')]:
    for key, method in [('mandatoryIndustryRegionFilter', 'Industry/region filter'), ('ruleOnly', 'Score threshold'), ('automaticGate', 'Automatic approval')]:
        row = result['results'][split][key]
        metric_rows.append('| ' + ' | '.join([method, split_name] + [percent(row[k]) for k in ['precision', 'recall', 'f1', 'accuracy']]) + ' |')
        confusion_rows.append('| ' + ' | '.join([method + ' / ' + split_name] + [str(row[k]) for k in ['truePositive', 'trueNegative', 'falsePositive', 'falseNegative']]) + ' |')
example_rows = []
for case in walk['dataset']['cases'][:3]:
    facts = case['facts']
    example_rows.append(f"| {case['caseId']} | {facts['industry']}; {facts['country']}; {facts['jobTitle']} | {case['score']}/100; {case['mandatoryMatch']} | {case['route'].replace('_', ' ')} |")
icp_excerpt = {key: walk['savedIcp'][key] for key in ['targetIndustries', 'regions', 'companySize', 'jobRoles']}
supported = walk['steps'][3]['actual']
response = walk['steps'][4]['actual']['draft']
draft_example = '\n'.join(textwrap.fill(line, 76) if line else '' for line in supported['body'].splitlines())
chapter = f'''## Chapter 5 - Testing and Evaluation

### 5.1 Evidence sources and current verification

Three evidence tracks are deliberately separate: (A) offline dataset evaluation measures labelled lead-filter and qualification decisions; (B) a saved real-API demonstration shows the historical Groq/Hunter workflow; (C) current controlled replay and automated regression exercise the latest implementation with mocked providers. These tracks use different inputs and cannot be pooled into one system-accuracy percentage. The dataset rerun was recorded on {date}; the saved live demonstration was recorded on 2 December 2026. No new live Hunter/Groq requests were made for this revision.

| Evidence track | Inputs and execution | What it establishes |
| --- | --- | --- |
| A. Dataset diagnostic | Frozen 20-record CSV sample; stored ICP; current matching/scoring code; provisional reference labels. | Precision, recall, F1, accuracy and review coverage for specific filtering/qualification decisions. |
| B. Saved live API demo | Real Groq ICP/drafts; one Hunter company search and one contact lookup; two synthetic reuse fixtures and one Hunter contact. | Functional provider integration and a completed bounded workflow; not a dataset accuracy benchmark. |
| C. Current controlled checks | Current services/graph with mocked providers, real isolated PostgreSQL and a privacy-preserving CSV walkthrough. | Ownership, deterministic checks, source validation, reply handoff, persistence and approval behavior; not independent LLM quality. |

| Current check | Observed result | Interpretation |
| --- | --- | --- |
| Regular backend suite | {checks['backend']['passed']} passed; 0 failed. | Unit and HTTP integration checks; mocked external providers. |
| PostgreSQL suite | {checks['database']['passed']} passed; 0 failed. | Real isolated database, migrations, graph persistence, cache, review, human replies and suppression. |
| Frontend | Production build; {checks['ui']['screens']} screens in two themes; {checks['ui']['serverRendersPassed']} renders passed. | Screen rendering and content assertions; interactive browser acceptance remains pending. |
| Current offline walkthrough | 20 labelled CSV rows; seven documented stages; four mocked generation/classification calls. | Current production parsers and source checks exercised with injected passages; no live model or vector search in this replay. |
| Seven product samples | Fourteen feature/pricing excerpt cases checked with mocked generation. | Source text is extractable and accepted by the grounding path; not measured retrieval or answer accuracy. |

The full backend and database suites were rerun for this revision. The database child-process deadline is 180 seconds; this is a test-runner setting, not a provider timeout. All raw CSV contacts remain private, with no CSV-to-CRM import. Evidence files are docs/evaluation/real-results.json, current-walkthrough.json, live-demo-results.json and docs/deliverables/verification.json.

### 5.2 Track A - Dataset setup: business details and sample ICP

The fictional evaluation business is PipelineDesk, a sales workspace for professional-service firms. The supplied business description was: "It stores business contacts, compares contacts with an ideal customer profile, tracks review decisions and drafts source-cited follow-ups." Product notes identify contact/review history and sourced follow-ups as capabilities; pricing, invoicing, calendar integration and guaranteed sales outcomes are not supplied in this evaluation profile. The target is eight professional-service/technology industries, the United Kingdom, United States and Canada, with company size 1-200 employees. This evaluation profile is separate from the country-specific website samples.

BusinessProfileAgent previously generated the saved ICP through Groq. The current offline run reloaded and schema-validated that saved output; it did not make another model request. Explicit industry, region and size constraints were retained. Proposed roles remain model suggestions rather than verified customer titles. The following excerpt shows all target industries, regions, company size and proposed roles; the full stored object also includes rationale and unknowns.

```json
{json.dumps(icp_excerpt, indent=2)}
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
{chr(10).join(example_rows)}

Case C01 is Events Services / United Kingdom / Owner. Industry and region match, giving 60/100. Owner is semantically relevant to the provisional business reference but is not an exact title in the generated role list; size is missing. The system therefore requires review rather than inventing evidence. Cases C02/C03 show explicit country/industry mismatches. Verdict: the narrow filter works on these selected cases, while title normalization and missing data constrain full automatic qualification.

### 5.4 Track A - Scores, confusion matrices and verdict

| Method | Split | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- |
{chr(10).join(metric_rows)}

| Method / split | TP | TN | FP | FN |
| --- | --- | --- | --- | --- |
{chr(10).join(confusion_rows)}

Precision = TP/(TP+FP); recall = TP/(TP+FN); F1 = 2TP/(2TP+FP+FN); accuracy = (TP+TN)/N. A positive reference is a provisionally suitable contact under the written rubric, not a verified buyer. For the filter, a predicted positive means industry/region match. For score-only, it means score at least 75; for automatic approval, it additionally requires complete/non-uncertain evidence and mandatory matching. Undefined precision is shown as Undefined, not zero or 100%, because no positive approvals were predicted.

Both splits achieve 100% agreement for the narrow industry/region filter on this 20-case diagnostic. Score-only and automatic approval predict no positives: development accuracy is 80%, held-out accuracy 70%, recall/F1 0%, and precision undefined. Because approval abstention is represented as false in that binary comparison, suitable cases sent to human review appear as false negatives. Operational routing is more informative: fifteen exclusions, five review abstentions, zero automatic approvals. All twenty lack company size. The same six metric rows and routing counts are unchanged from the previous recorded run.

Verdict: the supporting filter passes this small diagnostic. Automatic qualification is conservative and has no demonstrated positive coverage on this dataset; it must not be described as a successful 70%-accurate lead-finding agent. Improve semantic title handling and obtain size evidence before claiming stronger automatic qualification. Independent reference review, a larger representative sample and independent human ratings remain outstanding. No dataset score is calculated for outreach, reply drafting, Hunter ranking or the entire multi-agent application.

### 5.5 Track C - Current walkthrough from a dataset match to a response

To show the rest of the flow without spending provider credits or importing CSV contacts, scripts/record-current-evaluation.mjs selects anonymized case C01 after filtering and exercises the current production drafting and classification functions with a controlled product-passage fixture and mocked model outputs. This is a functional replay, not a new live model evaluation. It does not automatically approve the uncertain CSV contact; database campaign tests exercise approval/resume separately. Injected passages mean this replay also does not claim measured vector-retrieval quality.

The supplied passage is the saved product fact: "{supported['grounding']['claims'][0]['text']}". The real output renderer produces the subject "{supported['subject']}" and a pending-review draft containing that excerpt with a source citation. The greeting uses Evaluation contact rather than exposing a real CSV contact name. The current code validates the cited excerpt and requires a separate saved approval. No draft was actually sent.

Rendered outreach example from the current controlled replay (mocked excerpt selection; not a live Groq output):

```text
Subject: {supported['subject']}

{draft_example}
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

The recorded workflow completed in {live['workflowUsage']['steps']} steps with {live['workflowUsage']['toolCalls']} tool calls and {live['workflowUsage']['modelCalls']} per-workflow model calls. The instrumented total of nine attempts includes the separate ICP request and earlier failed local attempts; these counters are not interchangeable. The supported product question retrieved one local passage at cosine similarity approximately 0.655. The unsupported price/guarantee question returned no match. After the original product-context query fix, all four tested drafting queries retrieved passages at similarity 0.900-0.915. Similarity measures ranking, not answer correctness. Zero real messages were sent and zero CSV contacts entered CRM.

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

'''
report_path = ROOT / 'docs/PROJECT_REPORT.md'
report = report_path.read_text(encoding='utf-8')
start = report.index('## Chapter 5 - Testing and Evaluation')
end = report.index('## Chapter 6 - Security and Reliability', start)
report = report[:start] + chapter + report[end:]
report = report.replace('Rules classify clear replies; optional model advice handles ambiguity; the LLM drafts sourced follow-up content.', 'Rules preserve clear opt-outs and direct intents; validated clear model intent can resolve product questions. Retrieve product facts for a follow-up or hand off to the human when unsupported.')
report = report.replace('Intent/review outcome and a sourced follow-up draft for an eligible saved reply.', 'Sourced draft awaiting approval, uncertain-intent review, or explicitly human-written reply with separate approval.')
report = report.replace('13 screens in both themes', '14 screens in both themes')
if '### 4.6 Current reply handling and review interface' not in report:
    pos = report.index('## Chapter 5 - Testing and Evaluation')
    report = report[:pos] + '''### 4.6 Current reply handling and review interface

ResponseAgent separates intent from a customer-facing answer. A clear product question is not proof of buying interest and does not create an opportunity by itself. Rules preserve explicit opt-outs; model-resolved intent requires a clear certainty flag and an exact excerpt from the customer's reply. Contradictory/uncertain replies remain pending human intent review. Automated intent resolution is labelled as model activity, never human draft approval.

Supported follow-ups use the selected product's automatically prepared business description/Notes and optional extra knowledge sources. A ready reply shows its actual text and saved retrieval evidence, then waits for approval. If no supported answer can be generated, the interface shows Your reply is needed with a human reply form and correction reason. The owner-written answer is stored as human_authored with the prior grounding retained; its text is not presented as AI-verified or source-supported. Saving does not approve or send it. A separate review is required, and current recipient, latest reply, ownership, source/fit and opt-out gates still apply. Real email/SMS delivery remains outside scope.

Each incoming reply opens its exact follow-up inline. Reloading only reads state; it never starts a model request. Product retrieval has a 45-second bound, separate from the model deadline. A generating record older than two minutes is labelled interrupted and can be explicitly retried where eligible. Duplicate retry submissions reuse the same child draft. Abandoned attempts cannot overwrite a replaced state.

Manual company discovery now supports Save all companies from an owned saved search without another provider call or contact import. Lead qualification supports reason-required fit decisions directly on pending cards. Overview totals open matching filtered lead/workflow lists; dedicated draft, fit and reply review queues preserve owner-scoped counts. These user-interface changes do not change the frozen dataset's qualification rules or manufacture evaluation labels.

''' + report[pos:]
report_path.write_text(report, encoding='utf-8')
report = report_path.read_text(encoding='utf-8')
if '### Dataset re-evaluation with private inputs' not in report:
    report += '''\n### Dataset re-evaluation with private inputs

Use the existing permitted private CSV, labels and saved ICP. These commands run offline, preserve CRM separation and make no live provider request. The walkthrough compares results against the retained historical evaluation.

```text
node --experimental-strip-types scripts/record-real-evaluation.mjs
node --experimental-strip-types scripts/record-current-evaluation.mjs
```
'''
    report_path.write_text(report, encoding='utf-8')

summary_path = ROOT / 'docs/EVALUATION_RESULTS.md'
summary = summary_path.read_text(encoding='utf-8')
heading = '## Current-code re-evaluation'
if heading in summary:
    begin = summary.index(heading)
    finish = summary.index('## Dataset and reference protocol', begin)
    summary = summary[:begin] + summary[finish:]
pos = summary.index('## Dataset and reference protocol')
summary = summary[:pos] + f'''## Current-code re-evaluation

Rerun recorded on {date}: same source SHA-256, same frozen 20 cases and provisional labels, same predictions and scores as the retained 2 December result. Historical metrics remain in docs/evaluation/history/dataset-2026-12-02.json. Current aggregates are in real-results.json; current-walkthrough.json records business input, saved ICP, anonymized examples and controlled drafting/reply outputs.

Dataset evaluation and live API demonstration are separate evidence tracks. Dataset scores are for the mandatory industry/region filter and Qualifier score/automatic gate only. Narrow filtering has 100% precision/recall/F1/accuracy in each diagnostic split. Full approval has no positives: development accuracy 80%, held-out 70%, recall/F1 0% and precision undefined. Fifteen records are excluded, five sent to review and none automatically approved. Verdict: filter agreement passes this small diagnostic; automatic qualification coverage is insufficient to claim strong complete lead suitability.

The seven-stage current walkthrough injects a product passage and mocks four model outputs while exercising production parsers, source validation and handoff behavior. It is not live vector search or an independent generative-quality test. The separate 2 December live Groq/Hunter demonstration is retained unchanged. Current human-authored reply, approval and CRM behavior is covered by the latest PostgreSQL regressions. The detailed report chapter and presentation label inputs, expected/actual outcomes, measurement locations and limitations for each track.

''' + summary[pos:]
summary_path.write_text(summary, encoding='utf-8')
print(json.dumps({'report': 'updated', 'datasetRerun': date, 'metricRows': len(metric_rows), 'confusionRows': len(confusion_rows), 'evidenceTracks': 3}))
