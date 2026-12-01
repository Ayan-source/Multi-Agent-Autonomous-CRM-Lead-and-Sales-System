# Security and privacy review

Scope: local course demonstration using the existing Express/Prisma backend and React frontend. This is a source/test review, not a penetration-test certification or production approval.

| Area | Implementation and evidence |
| --- | --- |
| Authentication | Scrypt password hashes, random session cookies, database-stored token digests, eight-hour expiry. Regular auth tests and isolated storage/expiry tests. |
| Registration/login abuse | Bounded input, per-IP attempt limiter and bounded model/tool budgets. Rate limits are process-local; a restart clears auth request counters. |
| Cookies and writes | HttpOnly, SameSite=Lax, Secure in production; mutation origins are checked against the configured application origin. Duplicate session cookies are rejected. |
| Ownership | Authenticated user determines owner IDs. Cross-owner profile, research, lead, knowledge, draft, review, response and workflow tests return no private data. |
| Private responses | API-wide no-store, nosniff, frame denial, no Express version disclosure. Error output uses controlled messages and omits raw provider credentials. |
| Model/tool boundary | Structured output validation, bounded tools, explicit external-research option and durable attempt budgets. Saved source passages and review checkpoints gate outreach. |
| Contact handling | Only explicit simulated contact/reply actions. Opt-out hashes persist per owner and block future drafting/simulation, including recreated leads. |
| Dataset | Reserved offline evaluation only; file and private evaluation directory are ignored. Permitted use remains unconfirmed. No raw dataset was evaluated during this work. |
| Demo seed | Existing account only, owner-scoped synthetic .example.test contacts, transactional writes, deterministic IDs and no embedded password. Reseeding preserves saved progress. |

`backend/test/security.test.ts` verifies headers, unauthorized requests, hostile origins and duplicate cookies. The database suite exercises owner boundaries and opt-out/retry behavior. The frontend stores only appearance in localStorage; it never stores session tokens there.

## Limits before public hosting

The selected setup is a local demonstration. Keep `.env`, raw contacts, database dumps, private ratings and local model caches outside Git. No telemetry or third-party frontend fonts are required; Onest files are served locally with their license.

Public hosting needs an explicit configuration review: HTTPS, production cookie/origin settings, same-origin frontend/API routing, a durable shared rate limiter for multiple API instances, email verification/password recovery, retention/deletion policy, backups, dependency updates, and a decision about permitted contact processing. LangGraph checkpoint payloads should be included in retention/deletion planning. Ordinary CRM deletion does not promise physical removal of all workflow checkpoints/backups. Do not publish the loopback development server as a production deployment.

No live Hunter/Groq verification was performed or authorized as part of these checks. Their account quotas and data terms remain the operator's responsibility.
