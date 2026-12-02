# Local demonstration and review

The demo uses fictional `.example.test` contacts. No real messages are sent. The seed does not call Hunter/Groq or download an embedding model. Register a normal account first; no demo password is embedded in the repository.

## Start and prepare

### Saved evaluated account

The completed evaluation is already saved under `evaluation.demo@example.test`. Its local demo password is documented in `backend/.env.example`; it is an ordinary account. The second account, `evaluation.other@example.test`, demonstrates isolation and has its own separate profile. These credentials were created for this local evaluation, not for production use.

After starting the two npm applications below, open `http://127.0.0.1:5173`, sign in to the primary account and inspect the latest **completed** campaign. Its direct path is `/workflows/c4e71186-7760-4393-83fb-d4be6590336f`. Earlier failed local model attempts remain in history for traceability; choose the completed run for the demonstration.

The account contains two fictional saved-lead fixtures and one Hunter contact; three initial drafts plus one follow-up; interested, not-interested and unsubscribe replies; one simulated opportunity and one persisted opt-out. Four contact activities are explicitly simulated. Reviews in this controlled rehearsal are explicitly labelled automated evaluation decisions, not human quality ratings. Independent human acceptance remains pending.

Inspect Business profiles → selected ICP; People & leads → sources, qualifications, drafts and timeline; Campaigns → decisions and completed state; Product knowledge → indexed business brief; Dashboard → saved counts. Sign in to the second account separately and verify that primary data is absent. Viewing saved results does not need another Hunter search; **Find leads** starts a new search only when clicked.

To recheck saved evidence without requesting new leads or drafts:

```powershell
node --experimental-strip-types backend/src/evaluation-demo.ts verify
node scripts/record-live-demo.mjs
node --experimental-strip-types scripts/record-real-evaluation.mjs
```

The rest of this guide includes optional fresh fixtures and user acceptance scenarios.

From the repository root:

```powershell
docker compose up -d db
npm run db:migrate --prefix backend
npm run workflows:setup --prefix backend
```

Start the two applications in separate terminals:

```powershell
npm run dev --prefix backend
```

```powershell
npm run dev --prefix frontend
```

Open `http://127.0.0.1:5173`, register and sign in. Set `DEMO_OWNER_EMAIL` in `backend/.env` to your registered email, then run:

```powershell
npm run demo:seed:preview --prefix backend
npm run demo:seed --prefix backend
```

The preview is read-only. The actual seed transaction creates one fictional StockPilot business profile, a selected prewritten ICP, three owned demo leads and two product knowledge sources. It does not create/reset an account. Rerunning it reuses deterministic IDs and preserves existing progress. It rejects a conflicting existing demo identity instead of overwriting unrelated records. For a clean rehearsal, register a separate demo account rather than resetting real records. The older `db:seed` is a low-level database fixture command; this owner-scoped `demo:seed` is the user-facing demo setup.

## Automatic campaign review — pending

**Simplified lead-finding review:** Open **Leads**, choose your business (or open its selected ICP), then click **Find leads**. This button requests a batch of up to two suitable saved leads plus one Hunter contact. No manual company saving or contact import is required. The agent may make at most one company search and one contact lookup; cached/empty/duplicate results can reduce actual requests or contacts. Results appear inline, in campaign details and automatically in the main Leads table. Review fit exceptions before outreach. Opening the page makes no Hunter request.

**Delete review:** On a disposable test contact, click **Delete lead** in the list or details. Cancel first, then confirm. Verify the row disappears after refresh. The deletion removes CRM records and preserves any existing opt-out hash; it does not newly blacklist the email or erase saved provider searches.

1. Open **Campaigns** (or **Start agent campaign** on a business profile). Select the profile and its selected ICP, leave automatic mode enabled and start with a lead goal of **1**.
2. With research disabled, a compatible fresh uncontacted saved lead should be reused. With research explicitly enabled, the agent may use Hunter and save returned companies/contacts automatically. This consumes live allowance only when you choose that option and no usable cache exists. Automated tests never use your key.
3. Inspect **Agent decisions and activity**, result counts, sources and selected lead links. Missing Hunter fields remain unknown; approve/reject any genuine fit-review exception.
4. Enable draft preparation when you choose to use Groq. The agent prepares a versioned brief from your business description/notes and local embeddings; you can add more product knowledge. Review the cited initial draft on the lead.
5. Save the draft decision. Within the worker polling interval, the automatic campaign continues without clicking Resume. An approved draft records simulated contact and waits for your demo reply.
6. Save an interested reply. The campaign updates CRM, prepares a grounded response draft and waits for its review. Approve it to record one final simulated follow-up batch and finish. Rejecting drafts prevents their simulated contact. A newer decline/opt-out blocks an older response draft.
7. Refresh and inspect the timeline: no duplicate logical activities/opportunities should appear. Compare the campaign lead goal with actual selected results; a partial/empty research result must not be treated as a full goal.

Commands are the same backend/frontend start commands above. Run `npm run db:migrate --prefix backend` and `npm run db:generate --prefix backend` after pulling the campaign migrations. No new package installation is needed.

## Review A: interface and access — pending

1. On `/`, review the approved homepage in Light and Dark. Open Sign in and Register. Check keyboard focus and mobile widths.
2. After login, verify navigation to Dashboard, Business profiles, Saved companies, People & leads, Workflows, Product knowledge and both review queues.
3. Reload a protected screen and verify that the session and chosen appearance restore. Sign out, then open `/dashboard`; it must ask you to sign in.
4. Register another account and confirm the first account's leads/profiles do not appear. Do not share or publish account credentials.

## Review B: saved-lead workflow — pending, no provider needed

1. Open the seeded business profile and inspect the selected fictional ICP.
2. Open Workflows. Select the demo profile. Keep **Enable Hunter research** and **Prepare sourced outreach drafts** off.
3. Start the run. It uses saved CRM leads. Inspect the fit decisions and any pause for an uncertain lead. Use Fit reviews to save a decision with a reason, then resume the matching run.
4. Open each lead's evidence and activity timeline. Refresh Dashboard. Compare counts with the saved records. A high numeric score does not bypass missing-evidence review.
5. Repeat a resume or refresh; it must not create duplicate logical actions.

Expected seed: Sam has complete retail/Pakistan/size/owner evidence, Amina has missing industry/size/role evidence, and Daniel has an incompatible industry/region. The precise run order is determined by the saved candidate selection, not by the order of this description.

## Review C: grounded draft and reply — pending, explicit model usage

Only do this when you choose to use Groq. Set valid backend `GROQ_API_KEY` and `GROQ_MODEL`, then restart the backend. No key is required for the automated tests.

```powershell
npm run embeddings:check --prefix backend
```

The model is already prepared in this workspace; this check stays offline. In Product knowledge, choose the seeded profile and prepare its two documents. Inspect a semantic search result and source passage. Preparation uses local embeddings; draft generation uses the configured language model.

1. Start a new workflow with the demo profile, **Hunter research off** and **Prepare sourced outreach drafts on**.
2. Resolve fit reviews if requested. Open generated drafts on the lead pages. Inspect citations and reject unsupported content; approve a supported draft with a reason.
3. Resume the matching workflow. It simulates contact only after approval, then waits for a saved simulated reply.
4. On the lead's reply section, select the matching simulated contact and submit `I'm interested, schedule a call`. Resume the workflow and inspect one simulated opportunity, the timeline and dashboard.
5. On another suitable contact/path, try `What does that mean?`; resolve the reply review before resuming. Try `Please unsubscribe me` and confirm new drafts/simulations are blocked. Do not mix unrelated contact activities when recording a reply.
6. Refresh/retry and verify that one logical response/action remains one record. Record what you actually observed in the evaluation notes.

## Optional live research — not run by the agent

Hunter company discovery, contact lookup and email verification consume account allowance and have separate application attempt limits. Only enable research when you deliberately choose a live request. Saved/cached results remain available without issuing another search where the cache/service policy allows it. Dataset rows never become application discovery results.

## Evidence and presentation

```powershell
npm test --prefix backend
docker compose --profile test up -d db-test
npm run test:db --prefix backend
npm run build --prefix frontend
npm run test:ui --prefix frontend
npm run eval:leads --prefix backend
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
```

See [EVALUATION.md](EVALUATION.md) for independent labels and the human draft rubric, [PROJECT_REPORT.md](PROJECT_REPORT.md) for the implementation report, and `deliverables/verification.json` for the observed automated results. Add real measurements only after collecting them; synthetic counts do not estimate real conversion rates.

## Stop

Press Ctrl+C in each application terminal, then:

```powershell
docker compose stop db db-test
```

This stops containers and preserves the development volume. The test database uses temporary storage. Do not use volume-deletion/reset commands for this rehearsal.
