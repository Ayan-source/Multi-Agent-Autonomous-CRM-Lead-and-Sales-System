"""Evaluation slides in the project's existing navy/white presentation style."""
import json


def evaluation_slides(root):
    read = lambda path: json.loads((root / path).read_text(encoding='utf-8'))
    results = read('docs/evaluation/real-results.json')
    walk = read('docs/evaluation/current-walkthrough.json')
    live = read('docs/evaluation/live-demo-results.json')
    slides = []

    def add(title, body, notes, track='A / OFFLINE DATASET', kind='evaluation-stage', **extra):
        slides.append(dict(title=title, eyebrow=track, kind=kind, body=body, notes=notes, **extra))

    add('Dataset evaluation: business input', [
        'PipelineDesk: contacts, qualification and sourced follow-ups.',
        'Target: 8 professional-service and technology industries.',
        'Regions: United Kingdom, United States and Canada.',
        'Company size: 1-200; buying intent remains unknown.',
    ], 'Step 1. Use the actual evaluation profile, not the later single-country website sample. PipelineDesk is a fictional sales workspace. Its saved description says it stores business contacts, compares them to an ICP, tracks review decisions and drafts source-cited follow-ups. Product facts do not specify pricing or guaranteed outcomes. The eight target industries are Events Services, Marketing And Advertising, Accounting, Design, Information Technology And Services, Computer Software, Management Consulting and Staffing And Recruiting. This defines the provisional reference rubric; it does not establish real demand.')
    add('Dataset evaluation: saved ICP', [
        'Saved real Groq output; revalidated without a new API call.',
        'JSON preserves the supplied industries, regions and size.',
        'Proposed roles include Partner, Principal and Managing Director.',
        'Verdict: constraints retained; independent ICP quality unscored.',
    ], 'Step 2. The real Groq ICP was generated in the saved 2 December demonstration. The current offline evaluation loads its full saved JSON, including seven proposed roles, rationale and unknowns, and checks schema/business constraints. The report reproduces the target and role fields. Suggested titles are not verified job titles: Owner and other semantically suitable dataset titles need not match this list exactly. No accuracy/F1 score is assigned to ICP generation.')
    examples = walk['dataset']['cases'][:3]
    add('Dataset evaluation: worked lead cases', [],
        'Step 3. CSV candidates are mapped only inside the evaluation harness. These anonymized cases come from the frozen sample; no names or emails are published. C01 has matching industry/region but unknown size and a semantically relevant Owner title not in the exact generated role list, so its score is 60 and it needs review. C02 has a country mismatch; C03 has an industry mismatch. Do not claim all discovered leads meet the complete ICP. Production lead discovery still uses Hunter and saved CRM data; no CSV records enter CRM.',
        kind='evaluation-cases', columns=['Case', 'Industry / country / role', 'Score', 'Route'], widths=[.8, 6.2, 1.2, 3.7],
        rows=[[row['caseId'], f"{row['facts']['industry']} / {row['facts']['country']} / {row['facts']['jobTitle']}", str(row['score']), 'Needs review' if row['route']=='review_required' else 'Excluded'] for row in examples],
        footer='20 frozen cases: 5 matches need review; 15 excluded; 0 automatic approvals.')
    metric_rows = []
    for split, short in [('development', 'dev'), ('held-out', 'held-out')]:
        for key, label in [('mandatoryIndustryRegionFilter', 'Filter'), ('ruleOnly', 'Score'), ('automaticGate', 'Auto approval')]:
            row = results['results'][split][key]
            metric_rows.append([f'{label} / {short}'] + [str(row[k]) for k in ['truePositive','trueNegative','falsePositive','falseNegative']] + [('N/A' if row[k] is None else f'{100*row[k]:.0f}%') for k in ['precision','recall','f1','accuracy']])
    add('Dataset scores and confusion counts', [],
        'Step 4. These are current rerun results, unchanged from the retained previous run, for the same 20 purposively selected records and provisional assistant references. Dev and held-out each contain ten records. TP/TN/FP/FN mean true positive, true negative, false positive and false negative. P is TP/(TP+FP), R is TP/(TP+FN), F1 is 2TP/(2TP+FP+FN), accuracy is (TP+TN)/N. N/A precision means no positive predictions. Filter is mandatory industry/region matching only, not Hunter company ranking or LLM tool-choice accuracy. Score and approval are qualification ablations. Withheld approval counts as false in the binary comparison; operationally all five matching records are review abstentions, not definitive unsuitable-lead verdicts.',
        kind='evaluation-metrics', columns=['Method / split','TP','TN','FP','FN','P','R','F1','Acc'], widths=[3.65,.7,.7,.7,.7,1.1,1.1,1.1,1.7], rows=metric_rows,
        footer='N/A: undefined precision. Labels are provisional; these are not full-agent accuracy scores.')
    add('Dataset verdict: matching versus approval', [
        'Filter: perfect agreement on this small diagnostic only.',
        'Qualification: all 20 lack company-size evidence.',
        '5 review abstentions; strict titles reduce automatic coverage.',
        'Verdict: useful filtering; full lead suitability needs review.',
    ], 'The current rerun preserves the source hash and old results. The CSV has 763 source records, including 98 missing industry values, but only twenty frozen diagnostic cases are scored. Five assistant-labelled positives and fifteen negatives are not independently confirmed. Filter precision/recall/F1/accuracy are all 100% in each split. Score-only and automatic approval have no positives, recall/F1 zero and undefined precision; accuracy 80% dev and 70% held-out reflects mostly negative cases, not successful autonomous lead finding. Improve semantic role handling and obtain size evidence before stronger claims. Independent labels and a representative sample remain pending.')
    add('Current replay: outreach and response', [
        'C01 + product-passage fixture -> sourced introduction.',
        'Feature question -> product_question + sourced follow-up.',
        'Unknown price -> held draft; no invented answer.',
        'Verdict: source-check paths pass; human quality unscored.',
    ], 'This is Track C, separate from live APIs. The replay uses anonymized facts from matching CSV case C01 and injects the actual PipelineDesk product-fact text as a controlled passage. Four mocked generation/classification outputs exercise current production parsers. Initial subject: A quick introduction. Supported reply: Does PipelineDesk store contacts and review history? Unsupported reply: What is the monthly price of PipelineDesk? Both usable drafts await approval; the unsupported one is held. This replay does not run vector retrieval, live model inference or automatic approval of the uncertain CSV lead. Full database tests separately exercise saved fit decisions and graph continuation. Functional source checks are not a human relevance score.', track='C / CURRENT CONTROLLED REPLAY')
    add('Current replay: a supported reply example', [
        'Customer: Does PipelineDesk store contacts and review history?',
        'Draft excerpt: PipelineDesk records contacts and review history.',
        'Evidence: cited product passage; mocked excerpt selection.',
        'Outcome: pending review; the human must approve the draft.',
    ], 'The current replay saves the full rendered draft in docs/evaluation/current-walkthrough.json. The excerpt here is a substring of its cited source sentence. Actual renderer subject: Following up on your reply. It greets Evaluation contact, thanks them for their reply, shows the selected exact source excerpt and asks whether a short conversation would be useful. This is a controlled production-code replay with mocked model output and an injected passage, not a live Groq generation or independent semantic-quality rating. The report shows a complete rendered introduction and the step-by-step follow-up outcomes. Unsupported pricing goes to handoff rather than inventing an amount.', track='C / CURRENT CONTROLLED REPLAY')
    add('Current ResponseAgent: answer or handoff', [
        'Ready answer: show the text and exact product passages.',
        'Unsupported answer: Your reply is needed + writing form.',
        'Human-written replies keep attribution and need approval.',
        'Database verdict: approval, opt-out and resume checks pass.',
    ], 'The latest behavior distinguishes intent classification from the customer-facing answer. Clear model intent requires certainty and verbatim reply evidence; ambiguous replies remain human intent review. A product question is not buying interest. Unsupported answers show a handoff; the owner writes a reply and explains the correction. The backend saves human_authored, preserves prior grounding and does not claim AI verification of the human text. Saving calls no model and does not approve or send. Separate approval is required. Full campaign regression proves the same draft ID can resume after human approval. Source/fit freshness, ownership, latest reply and suppression still apply. Reload is read-only; interrupted manual attempts have explicit idempotent retry. These are current mocked/database results, not retroactive claims about the earlier live demo.', track='C / CURRENT IMPLEMENTATION')
    add('Live API demo: business to contact', [
        'Real Groq: structured PipelineDesk ICP saved.',
        'LeadFinder: reuse 2 fixtures + save 1 Hunter contact.',
        'Research: 1 company search and 1 domain lookup.',
        'Qualification: 1 saved fit review; then continue.',
    ], 'Track B is the saved 2 December functional demonstration, not a new run. It uses the same fictional business target but different leads from the CSV diagnostic: two clearly labelled saved fixtures and one real Hunter-returned contact. No dataset contact was imported. BusinessProfileAgent uses real Groq; LeadFinder invokes bounded real Hunter research. The fit-review decision was explicitly automated evaluation review, not independent human ground truth. This proves integration and review pause/resume, not Hunter lead precision or recall.', track='B / SAVED LIVE API DEMONSTRATION')
    add('Live API demo: drafts, replies and CRM', [
        '3 introductions + 1 follow-up; 5 claims / 5 citations checked.',
        'Interested, not-interested and unsubscribe branches reached.',
        '1 simulated opportunity, 1 opt-out; no real messages sent.',
        f"{live['workflowUsage']['steps']} steps / {live['workflowUsage']['toolCalls']} tools / {live['workflowUsage']['modelCalls']} workflow model calls.",
    ], 'Saved historical evidence: actual Groq drafts, local MiniLM/pgvector passages and explicit simulated contact activities. Source checking verified all five claim excerpts against their citations; this is a source-support check, not independent semantic or human-quality accuracy. Supported local product retrieval similarity was .655; unknown price/guarantee returned no match. Four product-context drafting queries matched after the earlier query fix (.900-.915). Three prescribed replies led to expected outcomes, one opportunity and one suppression. Four simulated contacts, replay prevention and owner isolation were recorded. Nine instrumented model attempts include separate ICP and earlier failed attempts; the per-workflow count is six. Approvals were automated evaluation reviews. New human-handoff behavior was tested separately with mocked providers and must not be attributed to this saved live run.', track='B / SAVED LIVE API DEMONSTRATION')
    add('Measurement scope and final verdict', [
        'Accuracy / precision / recall / F1: CSV filter and fit gate only.',
        'Outreach / replies: source checks and scenario outcomes.',
        'Live APIs: functional evidence; no labelled lead-quality score.',
        'Overall: bounded workflow works; independent quality pending.',
    ], 'Where are scores calculated? evaluateFit and classificationMetrics calculate the dataset filter/score/gate metrics separately by split. ICP schema checks have no independent quality label set. RAG has matched/no-match examples and similarity, not labelled precision@k or recall@k. Drafts have citation and approval checks but no independent 1-5 human ratings. Reply scenarios and CRM persistence have pass/fail assertions, not a representative classification or conversion benchmark. No whole-system accuracy is claimed. The main limitation exposed by the dataset is missing size evidence and strict exact-title matching. Required future work: independent labels, representative samples, human ratings and interactive browser review.', track='EVALUATION / SCOPE AND VERDICT')
    return slides
