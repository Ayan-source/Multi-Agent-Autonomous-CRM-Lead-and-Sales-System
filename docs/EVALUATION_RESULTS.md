# Measured evaluation results

## Current-code re-evaluation

Rerun recorded on 2026-12-03: same source SHA-256, same frozen 20 cases and provisional labels, same predictions and scores as the retained 2 December result. Historical metrics remain in docs/evaluation/history/dataset-2026-12-02.json. Current aggregates are in real-results.json; current-walkthrough.json records business input, saved ICP, anonymized examples and controlled drafting/reply outputs.

Dataset evaluation and live API demonstration are separate evidence tracks. Dataset scores are for the mandatory industry/region filter and Qualifier score/automatic gate only. Narrow filtering has 100% precision/recall/F1/accuracy in each diagnostic split. Full approval has no positives: development accuracy 80%, held-out 70%, recall/F1 0% and precision undefined. Fifteen records are excluded, five sent to review and none automatically approved. Verdict: filter agreement passes this small diagnostic; automatic qualification coverage is insufficient to claim strong complete lead suitability.

The seven-stage current walkthrough injects a product passage and mocks four model outputs while exercising production parsers, source validation and handoff behavior. It is not live vector search or an independent generative-quality test. The separate 2 December live Groq/Hunter demonstration is retained unchanged. Current human-authored reply, approval and CRM behavior is covered by the latest PostgreSQL regressions. The detailed report chapter and presentation label inputs, expected/actual outcomes, measurement locations and limitations for each track.

## Dataset and reference protocol

The user-provided B2B CSV contains 763 records. The immutable source SHA-256 is `f011ab66dde54fd1e9f34d715cfaef6a46cf616e027ccbfcd59131df197d1068`. The source was not valid UTF-8; a Windows-1252 decoded copy was used for the private sample. Industry is missing in 98 source records; company size is absent throughout. Raw contacts and reference identifiers remain under ignored private paths, outside the CRM and public report.

A fixed, purposive 20-record diagnostic sample was frozen before production predictions, with 10 development and 10 held-out records. Five records received positive and 15 negative **assistant-authored reference labels** against the written PipelineDesk business target. These labels are provisional: independent human confirmation remains pending. The held-out partition is a frozen diagnostic partition, not an independently blinded or representative benchmark. The generated Groq ICP retains the eight target industries and three regions; title suggestions differ from several semantically relevant source titles.

## Observed results

| Method / split | TP | TN | FP | FN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Industry/region filter — development | 2 | 8 | 0 | 0 | 1.00 | 1.00 | 1.00 | 1.00 |
| Industry/region filter — held-out | 3 | 7 | 0 | 0 | 1.00 | 1.00 | 1.00 | 1.00 |
| Score threshold — development | 0 | 8 | 0 | 2 | Undefined | 0.00 | 0.00 | 0.80 |
| Score threshold — held-out | 0 | 7 | 0 | 3 | Undefined | 0.00 | 0.00 | 0.70 |
| Automatic approval gate — development | 0 | 8 | 0 | 2 | Undefined | 0.00 | 0.00 | 0.80 |
| Automatic approval gate — held-out | 0 | 7 | 0 | 3 | Undefined | 0.00 | 0.00 | 0.70 |

The filter checks industry/region only. Its perfect agreement on these deliberately selected, provisionally labelled records does not establish full lead quality or population accuracy. The strict score threshold does not recognize semantic title variants automatically. The approval gate withholds approval when evidence is incomplete: **15 records were explicitly excluded, five routed to review and zero approved automatically**. All 20 lack company size. Counting withheld approval as a negative gives the binary figures above; it must not be described as the system definitively rejecting five suitable businesses.

The offline calculation made zero provider calls and zero CRM writes. ICP generation used Groq separately. `recordedFullFlow` is not supplied for these CSV IDs; the saved live-provider demo uses separate fictional fixtures and Hunter evidence and is evaluated as a functional demonstration, not as dataset ground truth.

## Live demonstration

Two ordinary local demo accounts were created. Password login and HTTP owner isolation passed. A real Groq ICP was generated and saved under the primary account, with two clearly labelled fictional saved-lead fixtures. Hunter research, grounded drafting and response/CRM verification are recorded separately as each terminal stage completes. An uncompleted stage is not a passed result. Independent draft-quality ratings and browser acceptance remain pending.

The bounded research stage now passed: one company search and one contact lookup saved one Hunter contact, combined with the two fictional saved fixtures. Three selected leads pause at one evidence-based fit review. Local RAG indexed the actual business brief using cached MiniLM: the supported capability question retrieved a cited passage with cosine similarity 0.655, while an unsupported pricing/guarantee question returned no match at the unchanged retrieval threshold. This verifies retrieval and safe abstention; it does not yet establish generated draft relevance or quality. The local diagnostic was corrected to accept no-match abstention for unsupported questions, without reducing the similarity threshold or adding invented facts. Engagement subsequently completed; the final evidence is in `docs/evaluation/live-demo-results.json`.

A separate preflight exposed a production retrieval issue: recipient-only initial queries and a reply-only follow-up query returned no passage in all four cases. Draft retrieval was updated to include the profile's actual product description together with recipient evidence or the saved reply. Repeating the four real local-embedding queries retrieved the product brief in all four cases (cosine similarities 0.900–0.915). The retrieval threshold, source text, qualification policy and frozen dataset labels were unchanged. This is a functional query-context correction, not an independent relevance benchmark; generated-answer quality still requires downstream verification and human review.

## Reproduction

Run from the repository root. Direct Node commands preserve flags in Windows PowerShell:

```powershell
python scripts/prepare-dataset-evaluation.py
node --experimental-strip-types scripts/record-real-evaluation.mjs
node --experimental-strip-types backend/src/evaluation-demo.ts verify
```

Measured aggregates: `docs/evaluation/real-results.json`. Frozen source metadata: `docs/evaluation/real-data-audit.json`. Private annotation review: `backend/evaluation/private/reference-review.md`. Public documents must not include raw contact records, private label IDs or API credentials.

## Completed live functional run

The saved workflow completed: 12 steps, two tool calls and six workflow model calls, excluding separate ICP generation and earlier failed local attempts. Three initial drafts and one follow-up were source-backed and approved with explicitly labelled automated evaluation decisions. Post-run verification matched five saved claim excerpts to five citations in owned product sources. Three prescribed clear replies exercised interested, not-interested and unsubscribe branches. The CRM contains four simulated contact activities, one simulated opportunity and one persisted opt-out. An additional opted-out simulation was blocked; replay of the completed run was refused without adding an activity or making provider calls. Two real account logins and HTTP owner isolation passed. No CSV contacts were imported and no real messages were sent. These functional observations do not supply independent human draft ratings, general reply-classification accuracy or real conversion metrics.
