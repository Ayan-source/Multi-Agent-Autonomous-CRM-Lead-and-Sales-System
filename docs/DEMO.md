# Local demonstration and review

The demo uses fictional `.example.test` contacts. No real messages are sent. The seed does not call Hunter/Groq or download an embedding model. Register a normal account first; no demo password is embedded in the repository.

## Start and prepare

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
