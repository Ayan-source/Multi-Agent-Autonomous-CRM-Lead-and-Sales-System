# SalesGenie AI — Product requirements

## Purpose and users

SalesGenie AI is a university project that demonstrates a working B2B sales workflow: business profile → ideal customer profile (ICP) → lead discovery → qualification → outreach draft → response handling → CRM update → dashboard and human review. It should show several focused agents sharing state and using tools, with measurable results. It is a demonstrable prototype, not a production sales service.

The primary user is a sales manager who enters a business profile, reviews proposed leads and messages, and follows their status. The student developer and course evaluator need a repeatable demo that shows each decision, the data behind it, and what happens when data is incomplete or a step fails.

Deliver frontend screens incrementally with the corresponding backend features so the user can test each flow in the browser before development continues. Use a minimal, polished CRM interface with clear typography, restrained color, and accessible forms, tables, and navigation. Each UI task must state the browser steps and expected result for user review.

A user may save multiple business profiles for different products or campaigns. Each profile has its own ICP versions and selection; all profiles remain private to their owner.

## Product scope

### Required capabilities

1. Accept a business/product description and target industries, regions, company sizes, and other relevant customer traits. Produce a structured ICP that later steps can use.
2. Fetch live company and contact candidates through the Hunter API, with provider evidence, retrieval times, deduplication, and human review. Reserve the supplied B2B CSV for offline evaluation in an isolated workflow.
3. Score leads against the ICP with explainable rules, then add LLM reasoning where it improves a decision. Return a score, High/Medium/Low Fit category, and evidence or uncertainty. Route borderline or conflicting results to human review.
4. Generate professional, personalized outreach **drafts** grounded in known lead and business facts. Present them for review; the prototype must not send real email or SMS as part of the default workflow.
5. Classify simulated replies as Interested, Not Interested, Follow-up Required, or Unsubscribe. Treat unclear replies as requiring review. An opt-out prevents later outreach.
6. Store leads, scores, drafts, responses, status changes, and significant agent decisions in a CRM database. Retried updates must not silently create duplicate records.
7. Show a dashboard with lead counts, funnel stages, responses, review items, and workflow activity. Distinguish simulated outcomes from observed outcomes.
8. Demonstrate shared workflow state, tool use, conditional routing, retrieval of relevant business knowledge, and human oversight in one end-to-end scenario.
9. Allow any visitor to register an account, sign in, and sign out. Keep each user's leads, business profiles, ICPs, and future workflow/review/dashboard records private to that user. Reject anonymous requests and cross-user access. An optional seeded account supports development demos; ordinary users register through the application.

### Evaluation and quality

- Evaluate qualification against a permitted, labeled sample of the reserved CSV with precision, recall, F1, and accuracy, comparing it with a simple rule-based baseline. Keep evaluation records separate from the application CRM. Evaluate only attributes present in the dataset and record missing company information as a limitation.
- Review a sample of drafts for relevance, personalization, factual support, tone, and useful call to action.
- Record workflow failures, recovery behavior, time per lead, number of LLM calls, and estimated cost. Label synthetic funnel results as simulated.
- Validate user input and structured model output. Keep secrets out of code and logs, use synthetic or authorized demonstration contacts, respect dataset terms, and prevent repeated or unwanted outreach.
- Keep ordinary logic deterministic where practical; tests must mock paid/external services and cover missing fields, duplicates, ambiguity, opt-out, retries, and the end-to-end demo.

## Out of scope for the initial prototype

Live outreach, contact scraping, HubSpot/SendGrid/Twilio integration, model fine-tuning, and a production deployment are optional later extensions. None is required to prove the course workflow. An optional Critic/Verifier agent should be added only if ordinary validation cannot cover a demonstrated need.

## Acceptance criteria

The final course demo is acceptable when a sales manager can sign in, enter a business profile, obtain a structured ICP, fetch API-sourced candidates and inspect qualification evidence, review grounded outreach drafts, submit simulated replies including an unsubscribe, and see correct CRM records and dashboard counts. A rerun must avoid duplicate actions. An opted-out contact must remain suppressed. Anonymous requests must not expose CRM data. The project must include reproducible tests, a separate labeled dataset evaluation, and a report that distinguishes simulated outcomes from real observations.

## Current state and source of truth

As of 2026-12-01, the Express/React application implements authentication, owned CRM, business/ICP versions, Hunter research adapters, qualification/review, local RAG, persistent LangGraph orchestration, simulated outreach/replies, CRM reporting and the approved Studio design in both themes. Evaluation commands, CI configuration, synthetic demo fixtures, a report and a PowerPoint are prepared. Real dataset evaluation, human draft ratings, browser acceptance, Office rendering and hosted CI confirmation remain pending. PostgreSQL with pgvector runs in Docker; Express and React use separate npm commands. This PRD condenses the supplied proposals and later explicit user decisions, including Hunter discovery and CSV evaluation-only use. Status and pending reviews are tracked in [ROADMAP.md](ROADMAP.md) and [TASKS.md](TASKS.md).
