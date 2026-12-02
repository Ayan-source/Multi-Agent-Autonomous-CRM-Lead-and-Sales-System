# Campaign autonomy integration

The user clarified on 2026-12-02 that manual lead creation/import and repeated screen-to-screen coordination must not be the main workflow. The normal flow is: business context → approved ICP → start campaign → agents reuse/research/save/qualify/prepare drafts → user reviews exceptions/messages → workflow continues and updates CRM.

Manual CRM entry remains an optional fallback. Automated saving records provider evidence; it does not claim that the user manually reviewed the record. Outreach remains simulated. Tests mock Hunter/Groq, and no live provider requests are authorized by this implementation work.

## Agent boundaries

LeadFinderAgent owns reuse decisions, external research and saving provider-returned leads. This is only one responsibility in the multi-agent system. QualifierAgent owns fit and missing-evidence decisions; OutreachAgent owns grounded initial drafts; ResponseAgent owns reply interpretation and grounded follow-up drafts; CRMUpdateAgent owns validated status/activity changes. BusinessProfileAgent proposes the ICP. LangGraph coordinates automatic handoffs and pauses only where saved user decisions or additional supplied facts are required. Deterministic rules and transactions remain backend code rather than unnecessary LLM calls.

| Task | Implementable changes | Dependency | Status |
| --- | --- | --- | --- |
| A01 Campaign controls | Persist automatic mode and a bounded lead goal; expose a clear Start campaign form with explicit external-research/draft permissions. Keep older runs compatible. | Existing workflow | Implemented and tested |
| A02 Lead reuse | Rank owned saved leads against current ICP; inspect fit, suppression, contact history and freshness; avoid blindly reusing the newest three. | A01 | Implemented and tested; user reviews pending |
| A03 Research and saving | Give the LLM ICP/fact summaries and previous tool outcomes; automatically save provider-returned companies/contacts in campaign mode; preserve limits, deduplication and restart safety. | A01–A02 | Implemented and tested; user reviews pending |
| A04 Knowledge preparation | Turn user business description/notes into a traceable source, prepare current local embeddings when needed and ground drafts in that profile's supplied facts. Additional product sources remain supported. | A01 | Implemented and tested; user reviews pending |
| A05 Automatic handoffs | Resume eligible automatic runs after saved review decisions or replies; preserve approvals and avoid repeating incomplete external calls. | A03–A04 | Implemented and tested; user reviews pending |
| A06 Grounded follow-ups | Generate a reviewed response draft for suitable saved replies using relevant product passages; preserve opt-out priority and a bounded conversation flow. | A04–A05 | Implemented and tested; user reviews pending |
| A07 Campaign visibility | Show what the agent chose and why, tool/result provenance, saved leads, pending decisions and next action. Make campaign launch the normal path from profile/leads screens. | A01–A06 | Implemented and tested; user reviews pending |
| A08 Verification and documentation | Test empty CRM → mocked Hunter discovery → automatic saved leads → fit/draft/review → response/CRM, reuse-vs-search, budgets, duplicates, ownership and restarts. Update report/PPT to describe only completed behavior. | A01–A07 | Implemented and tested; user reviews pending |

Review checkpoints remain in docs/TASKS.md. Real provider use, browser acceptance and human evaluation stay pending until the user performs/confirms them. Do not describe the previous checklist as proof of this revised autonomy scope.

Later clarification: A09 adds a primary one-button search that explicitly combines up to two suitable saved leads and one Hunter contact. `includeHunterContact` persists this policy. The server bounds company/contact requests and hides manual import controls from the main flow. A10 adds owner-scoped lead deletion, confirmed in the UI, with CRM cascades and preserved opt-out hashes. Browser acceptance remains pending for both.

Implementation checks: 132 regular tests, 30 isolated database tests, frontend production build and 26 screen renders passed. The campaign integration additionally verifies automatic saving, a one-lead cap, owner isolation, saved-review continuation, reply grounding, newer-reply blocking, exhausted allowances, reuse without another provider call and legacy retry hashes. No live Hunter/Groq requests were made.
