# LLM role and working

This document explains the intended SalesGenie AI flow. It describes both implemented foundations and planned features; it does not mean the full agent workflow is finished. See `TASKS.md` for implementation and verification status.

## Overall user journey

A user registers or logs in, enters a business description and targets, generates and selects an ideal customer profile (ICP), finds leads through Hunter, qualifies them, and reviews personalized outreach drafts. Responses and resulting CRM changes are tracked in the same user's workspace.

Sending and replies are currently planned as simulations. Real message delivery requires a separate provider integration.

## Responsibilities

| Part | Responsibility |
| --- | --- |
| LLM | Understand descriptions, propose an ICP, request permitted tools, write explanations and drafts, and classify replies. |
| Backend | Authenticate users, validate inputs and model outputs, enforce permissions, execute tools, calculate rule scores, and save records. |
| Hunter | Supply actual company/contact data and email verification results through external APIs. |
| LangChain | Connect the model, prompts, structured tool definitions, and retrieval components. |
| LangGraph | Coordinate workflow steps, branches, retries, and human review. |
| PostgreSQL and Prisma | Store and query authoritative application records. |

Login, permissions, database writes, and validation remain ordinary backend code. Each user's profiles, ICPs, and leads must remain separate. The supplied CSV is reserved for isolated evaluation, not application lead discovery.

## 1. Creating and saving the ICP

The backend builds a prompt from a validated business profile. It tells the LLM which JSON fields to return and asks it to use supplied facts, suggest suitable buyer roles, and state uncertainty.

For example, a business might say: "We build inventory software for small retailers." Its profile also supplies target industries, regions, and company size.

The LLM generates a proposed ICP as structured JSON:

```json
{
  "targetIndustries": ["Retail"],
  "regions": ["Pakistan"],
  "companySize": "1-50",
  "jobRoles": ["Owner"],
  "rationale": "Matches the supplied business targets.",
  "unknowns": ["Buying intent is unknown."]
}
```

The backend parses and validates the response. Current validation rejects malformed JSON, extra fields, unsupported industries or regions, changed company-size targets, and missing required values. Suggested roles and free-text rationale still require human review; structural validation cannot prove every statement is true.

Only an accepted result can be saved through Prisma. The backend associates it with the user's profile and records prompt/model versions. The user can review and select a saved version for downstream matching. The LLM never connects directly to PostgreSQL.

```text
Business profile -> backend prompt -> LLM-generated JSON
                 -> backend validation -> Prisma -> PostgreSQL
```

Relevant code:

- `backend/src/services/ai/groq.ts`: LangChain Groq adapter.
- `backend/src/services/ai/model.ts`: model interface, timeout, and output bounds.
- `backend/src/services/ai/icp.ts`: prompt construction and ICP JSON validation.
- `backend/src/services/icp.service.ts`: ICP persistence and selection logic, started under I06.

## 2. Giving the agent access to search tools

The backend will explicitly provide the LeadFinderAgent's LLM with permitted tool definitions. Each definition contains a name, a description explaining its use, and a schema for its allowed arguments.

For example, `searchCompanies` will describe the company search capability and accept validated search criteria. Other planned tools include `findBusinessContacts` and `verifyBusinessEmail`.

The LLM can request one of those tools using structured arguments derived from the selected ICP. LangChain/LangGraph coordinates execution of the corresponding backend function. That function validates the arguments, applies limits, calls Hunter, and returns actual provider results with evidence.

```text
Selected ICP -> agent requests searchCompanies(arguments)
             -> backend validates arguments and calls Hunter
             -> provider results return to the agent/workflow
```

The LLM does not discover tools by itself, receive unrestricted database access, or invent verified contacts. Tool definitions and implementation come from our code. Model decisions remain subject to workflow limits and human review where required.

## 3. Deterministic lead scoring

Initially, the developer defines the scoring policy in backend code. The business supplies target values through its profile and selected ICP.

The proposed policy already started in `backend/src/services/scoring.service.ts` is:

| Factor | Proposed weight |
| --- | ---: |
| Industry matches | 35 |
| Region matches | 25 |
| Company size matches | 20 |
| Job role matches | 20 |

These weights are coded configuration, not database seed records. They remain subject to review. Matching compares known lead/company attributes with the ICP targets. Missing information earns no confirmed-match points and creates uncertainty. The same inputs and policy version must produce the same score.

The current proposed thresholds are High Fit at 75 or above, Medium Fit at 40-74, and Low Fit below 40. Missing attributes and results near a threshold are flagged as uncertain. Exact text matching is an initial baseline and can miss equivalent industry, location, role, or size descriptions; improvements need explicit normalization and tests.

The LLM may explain known evidence or uncertainty, but it cannot silently change the authoritative numeric score. A future feature could allow users to configure weights; that is not the initial implementation.

```text
Known lead facts + selected ICP + backend scoring policy
    -> deterministic score and factors
    -> optional LLM explanation
    -> human review when uncertain
```

## 4. RAG for business knowledge

Retrieval-augmented generation (RAG) provides relevant business knowledge when the LLM writes an outreach draft. Sources may include product descriptions, service details, pricing documents, FAQs, and communication guidelines supplied or authorized by the user.

The planned process is:

1. Split documents into chunks while preserving source IDs, versions, and locations.
2. Generate embeddings using a small downloaded Hugging Face model.
3. Store the chunks and vectors in PostgreSQL with pgvector.
4. Retrieve passages relevant to the current question or lead.
5. Give those passages, the business profile, and known lead facts to the LLM.
6. Validate the draft and its references, then present it for human approval.

For example, retrieval might find this product passage for a retailer lead:

> Our software supports low-stock alerts and barcode scanning.

The LLM can use those supported capabilities when writing the message. It should not invent an unsupported capability, such as a payment integration absent from the supplied sources.

```text
Business documents -> chunks + embeddings -> relevant passages
                                               |
Known lead facts + business profile ------------+
                                               v
                                  LLM draft with source references
                                               |
                                  validation and human approval
```

Hunter finds leads; RAG retrieves business knowledge. RAG reduces unsupported claims but does not guarantee factual accuracy. Retrieved text is untrusted data, not instructions, and source checks and human review remain necessary. User-supplied knowledge retrieval must respect the same ownership boundaries as CRM records.

## 5. Replies and CRM updates

Automatic campaigns now connect these responsibilities. LeadFinderAgent uses saved ICP/fact summaries and previous tool outcomes to select a research action, while backend tools save returned records. QualifierAgent checks evidence and fit automatically. OutreachAgent prepares product sources from the owner's description/notes and retrieves relevant chunks for its draft. ResponseAgent uses the saved reply as the retrieval question for a grounded follow-up draft. CRMUpdateAgent persists validated outcomes. LangGraph handles the handoffs and the worker continues after saved decisions. Human approval is still required for each initial/follow-up draft; all contact remains simulated.

Implemented response handling uses deterministic rules for clear simulated replies: Interested, Not Interested, Follow-up Required and Unsubscribe. Ambiguous replies receive optional LLM advice with quoted evidence and remain subject to human review. Eligible saved replies use LLM-selected, source-cited product excerpts for follow-up drafts. Backend rules enforce opt-outs and validate the resulting actions.

LangGraph coordinates the relevant agent steps. Backend services perform authorized, idempotent CRM writes, so retries do not create duplicate activities. The LLM interprets information and proposes text or decisions; validated application code controls the resulting actions.
