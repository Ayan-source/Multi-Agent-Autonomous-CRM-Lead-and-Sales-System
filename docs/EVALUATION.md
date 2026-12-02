# Offline evaluation

The dataset is reserved for evaluation. Offline commands never import it into the CRM, discover leads, contact anyone, or call Hunter/Groq. Raw CSV and private labels stay out of Git. The user explicitly authorized local evaluation; redistribution licensing remains unverified. The measured 20-record real-data diagnostic and its provisional-label limitations are in [EVALUATION_RESULTS.md](EVALUATION_RESULTS.md). Independent human validation remains pending.

Run the synthetic harness from the repository root:

```powershell
npm run eval:leads --prefix backend
```

This checks the measurement code using 12 author-written cases: six development and six held-out. These small synthetic cases are not evidence of accuracy on real contacts. Precision, recall, F1 and accuracy include confusion-matrix counts. Undefined ratios are `null`, not a claimed zero or perfect score.

For permitted CSV evaluation, create private files under `backend/evaluation/private/` (ignored by Git). Use `backend/evaluation/lead-mapping.ts` for the supported CSV columns. Company size is absent and stays unknown. Label fit against a written ICP independently of the implementation's predictions. Keep an immutable development/held-out split; never place duplicate contacts in different splits or tune on held-out labels.

`icp.json` has the same validated structure as a generated ICP:

```json
{"targetIndustries":["Retail"],"regions":["Pakistan"],"companySize":"1-50","jobRoles":["Owner"],"rationale":"Evaluation target defined before labeling.","unknowns":["Company size and buying intent are unknown."]}
```

`labels.json` is an array of `{ "id": "<SHA-256 of trimmed lowercase email>", "split": "development" or "held-out", "fit": true or false }`. Keep the mapping to source rows privately. Hashes are pseudonymous identifiers, not anonymous data. Require both splits and include positive and negative cases. The harness rejects duplicate contacts, duplicate labels and unmatched labels. It outputs aggregate counts only.

Run from `backend/` after confirming permitted use:

```powershell
node --experimental-strip-types src/eval-leads.ts --csv evaluation/private/sample.csv --labels evaluation/private/labels.json --icp evaluation/private/icp.json --permission confirmed
```

The rule baseline is the saved score threshold. The automatic gate additionally respects missing evidence, uncertainty and mandatory matching. This is an ablation of deterministic checks, not a comparison with an LLM. A full-flow comparison requires separately observed decisions on exactly the same labeled sample IDs. Supply `--predictions evaluation/private/full-flow.json`, an object mapping each ID to its final boolean decision. Record the run IDs, model/prompt versions, review policy, reviewer and timestamp privately. Do not call those decisions independently measured unless you actually observed them. Human approvals must be disclosed as part of that flow.

## Draft rubric and cost observations

A human reviews each draft against its saved source passages, recipient evidence and selected ICP. Score every dimension from 1 to 5: 1 unacceptable, 3 usable after edits, 5 ready for approval.

| Dimension | What to inspect |
| --- | --- |
| relevance | The product capability fits the stated ICP and available lead facts. |
| personalization | Uses verified recipient facts without guessing pain, intent or relationships. |
| sourceSupport | Every factual product claim has support in a saved passage. |
| tone | Clear, respectful and suitable for the business context. |
| callToAction | A specific, proportionate next step without invented promises. |

Use a private ratings array with this schema; replace every value with your own observations:

```json
[{"id":"private-draft-reference","relevance":4,"personalization":3,"sourceSupport":5,"tone":4,"callToAction":3,"durationMs":900,"modelCalls":1,"estimatedCost":0,"failed":false,"simulated":true}]
```

The values above illustrate the format; they are not observed project results. Cost is an estimate you calculate from the actual provider usage, not inferred from a free-plan claim. Include failed attempts and review edits in your notes. This aggregation script does not verify the supplied ratings:

```powershell
npm run eval:drafts --prefix backend -- evaluation/private/draft-ratings.json
```

## Reliability evidence

`npm test --prefix backend` checks malformed/oversized model output, timeout, budget exhaustion, invalid tools, uncertain reply and deterministic unsubscribe with fake providers. `npm run test:db --prefix backend` checks persistence, owner isolation, stale evidence, retries, worker restarts, review pauses, duplicate prevention and opt-out suppression in PostgreSQL. Model access is mocked; live-provider quality and browser usability remain separate checks.
