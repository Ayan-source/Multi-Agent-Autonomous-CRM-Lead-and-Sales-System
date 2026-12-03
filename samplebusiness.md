# Sample businesses for website testing

Use one registered account and create these as seven separate business profiles. Copy the text below each field heading into the matching website field. The product names and capabilities are fictional test inputs; they are not claims about real companies. The profile titles below are labels for this document, not extra form fields.

## Product knowledge: no duplicate entry needed

The saved Business description and Notes become a Business profile brief automatically when preparing outreach. The backend chunks the brief and indexes it with the local embedding model in pgvector. Relevant passages are retrieved for outreach and follow-up replies. Additional Product knowledge documents are optional; re-entering the same description is unnecessary.

The ICP describes prospective customers, while the business brief describes your product. ICP versions for one profile share that profile's product knowledge. Separate products use separate profiles. All sample products are fictional: their listed capabilities are test facts, not claims about real companies. Each of the seven profiles below targets one country to make region tests easier.

## How to use the three test sections

Each profile has three independent sections, in this order:

1. ResponseAgent testing: paste the feature question as a simulated customer reply. The answer is already supported by Business description; no extra pricing source is needed. First approve an initial outreach draft and simulate contact so there is a recorded contact to reply to. Draft preparation automatically prepares that profile's business brief.
2. Retrieval testing: paste the question into Search product knowledge, choose Maximum passages 5 and click Find passages. This only retrieves source text; it does not generate an answer. Use the existing prepared Business profile brief from the previous drafting step. If it is not prepared, open that existing source's passages and click Prepare for search; do not create a pricing source just for this test.
3. Extra source information (pricing): an optional, separate example for adding more product knowledge. Copy its fields only when you want to test added pricing facts. Save it under the matching product, open View passages and click Prepare for search. All listed prices are fictional demo values.

Expected answers describe the supported meaning; generated wording can vary. Do not paste testing headings into business-profile fields. These examples do not change your existing database profiles or sources.

## Profile 1: StockPilot — Retail inventory software

### Business description

StockPilot is inventory management software for small retail businesses. It lets store teams record incoming stock, track quantities, scan product barcodes and view low-stock alerts. A shared dashboard helps owners and store managers identify products that need restocking and reduce manual spreadsheet updates. We want to find retailers that would benefit from organizing their inventory in one place. The product does not process payments or automatically place supplier orders.

### Target industries (comma separated)

Retail, Grocery, Consumer Goods

### Regions (comma separated)

Pakistan

### Target company size
x
1-50 employees

### Notes (optional)

Target business owners, founders, operations managers and store managers. Focus outreach on stock visibility, low-stock alerts and replacing manual inventory spreadsheets. Only mention the capabilities described above. Use the separate StockPilot demo product source for pricing and trial terms. Point-of-sale integrations, offline access and guaranteed savings are not confirmed. If a prospect asks about an unconfirmed detail, flag it for human review instead of inventing an answer.

### ResponseAgent testing - StockPilot

#### Customer reply

Does StockPilot support barcode scanning and low-stock alerts?

#### Expected response

Yes. StockPilot supports barcode scanning and low-stock alerts.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - StockPilot

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

Which StockPilot features help track stock and identify low inventory?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> StockPilot is inventory management software for small retail businesses. It lets store teams record incoming stock, track quantities, scan product barcodes and view low-stock alerts.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - StockPilot pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

StockPilot demo product facts and pricing

#### Version

v1

#### Source location

stockpilot-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
StockPilot supports barcode scanning and low-stock alerts.
StockPilot tracks stock quantities and records incoming stock.
StockPilot costs PKR 3,000 per month per store.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of StockPilot?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## Profile 2: PipelineDesk — Sales workspace for service firms

### Business description

PipelineDesk is a sales workspace for small professional-service firms. It lets teams store business contacts, organize leads by sales stage, record conversation notes and draft follow-up messages for review. A shared timeline shows previous contact activity so team members can see the next step for a prospect. We want to reach service firms that currently manage new-business conversations using spreadsheets and scattered notes. The product does not automatically send messages or provide accounting services.

### Target industries (comma separated)

Management Consulting, Marketing And Advertising, Information Technology And Services

### Regions (comma separated)

United Arab Emirates

### Target company size

1-200 employees

### Notes (optional)

Target founders, managing directors, partners, sales managers and business development managers. Focus outreach on keeping contact history organized and reviewing follow-ups in one workspace. This product does not promise more sales or verified buying intent. Use the separate PipelineDesk demo product source for pricing and trial terms. Integrations and security certifications are not confirmed. Request human review for commercial questions that cannot be answered from the business description.

### ResponseAgent testing - PipelineDesk

#### Customer reply

Can PipelineDesk organize contacts and draft sales follow-ups?

#### Expected response

Yes. PipelineDesk stores business contacts and drafts follow-up messages for review.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - PipelineDesk

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

How does PipelineDesk organize business contacts and follow-up messages?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> PipelineDesk is a sales workspace for small professional-service firms. It lets teams store business contacts, organize leads by sales stage, record conversation notes and draft follow-up messages for review.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - PipelineDesk pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

PipelineDesk demo product facts and pricing

#### Version

v1

#### Source location

pipelinedesk-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
PipelineDesk stores contacts and drafts sales follow-ups for human review.
PipelineDesk tracks sales stages, conversation notes and contact history.
PipelineDesk costs AED 149 per month per team.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of PipelineDesk?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## Profile 3: TeamLearn — Employee training software

### Business description

TeamLearn is an employee training workspace for growing software companies. HR and operations teams can publish onboarding checklists, upload internal training guides, assign learning tasks and track completion. Managers can see which onboarding activities are pending and keep training material in one shared location. We want to find software businesses that need a more consistent process for onboarding new employees. Customers supply their own training guides; the product does not process payroll or issue compliance certifications.

### Target industries (comma separated)

Computer Software, Information Technology And Services

### Regions (comma separated)

Singapore

### Target company size

11-200 employees

### Notes (optional)

Target heads of people, HR managers, people operations managers, operations directors and founders. Focus outreach on organizing onboarding tasks, sharing training guides and tracking completion. Do not claim automated compliance certification, payroll integration, a particular hosting location or measurable productivity gains. Use the separate TeamLearn demo product source for pricing and trial terms. Ask for human review when a prospect requests unsupported details.

### ResponseAgent testing - TeamLearn

#### Customer reply

Can TeamLearn assign onboarding tasks and track completion?

#### Expected response

Yes. TeamLearn supports onboarding checklists, assigned learning tasks and completion tracking.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - TeamLearn

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

Which TeamLearn features help manage employee onboarding?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> TeamLearn is an employee training workspace for growing software companies. HR and operations teams can publish onboarding checklists, upload internal training guides, assign learning tasks and track completion.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - TeamLearn pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

TeamLearn demo product facts and pricing

#### Version

v1

#### Source location

teamlearn-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
TeamLearn assigns onboarding tasks and tracks their completion.
TeamLearn supports onboarding checklists and uploaded internal training guides.
TeamLearn costs SGD 99 per month per team.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of TeamLearn?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## Profile 4: SiteSchedule - Cleaning team scheduling software

### Business description

SiteSchedule is a scheduling workspace for commercial cleaning companies. Operations teams can maintain customer-site lists, assign cleaners to shifts, publish site instructions and record completed visits. Supervisors can see uncovered shifts and pending visit checklists in one dashboard. It is intended for teams coordinating work across several customer locations. It does not provide GPS tracking, calculate wages or perform background checks.

### Target industries (comma separated)

Facilities Services

### Regions (comma separated)

United Kingdom

### Target company size

11-50 employees

### Notes (optional)

Target owners, managing directors, operations managers and scheduling managers. Focus on shift assignment, shared site instructions and visit completion. Do not assume a prospect has scheduling problems; ask whether these features would be useful. Use the separate SiteSchedule demo product source for pricing and trial terms. Mobile apps and payroll integrations are not confirmed. Do not invent compliance approvals, staffing guarantees or measurable savings. Refer unsupported questions for human review.

### ResponseAgent testing - SiteSchedule

#### Customer reply

Can SiteSchedule assign cleaners to shifts and record completed visits?

#### Expected response

Yes. SiteSchedule assigns cleaners to shifts and records completed visits.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - SiteSchedule

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

How does SiteSchedule coordinate cleaner shifts and customer-site visits?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> SiteSchedule is a scheduling workspace for commercial cleaning companies. Operations teams can maintain customer-site lists, assign cleaners to shifts, publish site instructions and record completed visits.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - SiteSchedule pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

SiteSchedule demo product facts and pricing

#### Version

v1

#### Source location

siteschedule-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
SiteSchedule assigns cleaners to shifts and records completed visits.
SiteSchedule stores customer-site lists and shared site instructions.
SiteSchedule costs GBP 39 per month per team.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of SiteSchedule?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## Profile 5: RouteBoard - Delivery operations workspace

### Business description

RouteBoard is an operations workspace for regional delivery and logistics businesses. Dispatchers can enter delivery jobs, assign jobs to drivers, maintain delivery checklists and record job status updates. Operations managers can view assigned, pending and completed jobs in one shared dashboard. It is intended for teams coordinating deliveries through spreadsheets and separate messages. It does not optimize driving routes, track live vehicle locations or calculate fuel savings.

### Target industries (comma separated)

Logistics And Supply Chain, Transportation/Trucking/Railroad

### Regions (comma separated)

United States

### Target company size

11-50 employees

### Notes (optional)

Target founders, operations managers, dispatch managers and logistics managers. Focus on job assignments, delivery checklists and shared status visibility. If asked about route optimization or live GPS tracking, explain that those features are not provided in this brief. Use the separate RouteBoard demo product source for pricing and trial terms. Driver mobile apps and carrier integrations are not confirmed. Never promise faster deliveries or specific reductions in costs. Refer unsupported questions for human review.

### ResponseAgent testing - RouteBoard

#### Customer reply

Can RouteBoard assign delivery jobs and show job status updates?

#### Expected response

Yes. RouteBoard assigns delivery jobs to drivers and records job status updates.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - RouteBoard

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

Which RouteBoard features help manage delivery jobs and their status?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> RouteBoard is an operations workspace for regional delivery and logistics businesses. Dispatchers can enter delivery jobs, assign jobs to drivers, maintain delivery checklists and record job status updates.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - RouteBoard pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

RouteBoard demo product facts and pricing

#### Version

v1

#### Source location

routeboard-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
RouteBoard assigns delivery jobs and shows job status updates.
RouteBoard maintains delivery checklists and a shared operations dashboard.
RouteBoard costs USD 49 per month per team.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of RouteBoard?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## Profile 6: StudioBrief - Creative project handoff software

### Business description

StudioBrief helps small design studios organize project briefs and internal handoffs. Account managers can create project briefs, attach client-supplied requirements, assign team responsibilities and record internal review comments. A project dashboard shows pending internal reviews and outstanding handoff tasks. It is intended for studios coordinating these activities across documents and chat messages. It does not create designs or provide an external client approval portal.

### Target industries (comma separated)

Design, Marketing And Advertising

### Regions (comma separated)

Canada

### Target company size

1-50 employees

### Notes (optional)

Target studio founders, managing directors, account directors and project managers. Focus on clear briefs, assigned responsibilities and internal review history. Do not claim that prospects have missed deadlines or dissatisfied clients. Use the separate StudioBrief demo product source for pricing and trial terms. Design-tool integrations, storage quotas and external sharing are not confirmed. Request human review for unsupported feature or commercial questions.

### ResponseAgent testing - StudioBrief

#### Customer reply

Can StudioBrief organize project briefs and internal review comments?

#### Expected response

Yes. StudioBrief supports project briefs and internal review comments.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - StudioBrief

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

How does StudioBrief organize project briefs and internal handoffs?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> StudioBrief helps small design studios organize project briefs and internal handoffs. Account managers can create project briefs, attach client-supplied requirements, assign team responsibilities and record internal review comments.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - StudioBrief pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

StudioBrief demo product facts and pricing

#### Version

v1

#### Source location

studiobrief-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
StudioBrief organizes project briefs and internal review comments.
StudioBrief assigns team responsibilities and tracks outstanding handoff tasks.
StudioBrief costs CAD 39 per month per team.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of StudioBrief?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## Profile 7: TalentTrack - Recruitment coordination workspace

### Business description

TalentTrack is a coordination workspace for recruitment agencies. Recruiters can record open job requirements, organize candidate records by hiring stage, add interview notes and assign follow-up tasks to colleagues. A shared board shows each candidate's current stage for a job requirement. It is intended for agencies coordinating candidate progress in spreadsheets. It does not source candidates, rank candidates using AI or run background checks.

### Target industries (comma separated)

Staffing And Recruiting

### Regions (comma separated)

Australia

### Target company size

11-50 employees

### Notes (optional)

Target agency owners, managing directors, recruitment operations managers and team leaders. Focus on candidate-stage visibility, interview notes and assigned follow-ups. Do not imply that the product makes hiring decisions or guarantees placements. Use the separate TalentTrack demo product source for pricing and trial terms. Job-board integrations, migration support and certifications are not confirmed. Refer unsupported procurement or security questions for human review.

### ResponseAgent testing - TalentTrack

#### Customer reply

Can TalentTrack organize candidate stages and interview notes?

#### Expected response

Yes. TalentTrack organizes candidate records by hiring stage and stores interview notes.

This answer is supported by Business description above. No extra source or pricing information is needed. ResponseAgent should classify the reply as product_question and prepare a sourced follow-up draft for your approval. Inspect Product context used for the Business profile brief. This question alone must not create an opportunity.

### Retrieval testing - TalentTrack

Use Search product knowledge for this profile. This test retrieves passages only; no customer reply is generated.

#### Question

Which TalentTrack features help track candidate stages and interview notes?

#### Maximum passages

5

#### Expected retrieved information

The prepared Business profile brief should return a passage containing these existing business details:

> TalentTrack is a coordination workspace for recruitment agencies. Recruiters can record open job requirements, organize candidate records by hiring stage, add interview notes and assign follow-up tasks to colleagues.

The passage may include surrounding description or Notes. Check the product name and relevant features, rather than expecting an AI-written answer or an exact passage count. This test does not require the extra pricing source below.

### Extra source information - TalentTrack pricing

Optional: add these fields on Product knowledge when you want to test additional pricing facts. This is separate from the ResponseAgent and retrieval tests above.

#### Source name

TalentTrack demo product facts and pricing

#### Version

v1

#### Source location

talenttrack-demo-guide.md, features and pricing

#### Product facts or guidelines

```text
TalentTrack organizes candidate stages and interview notes.
TalentTrack records job requirements and assigns follow-up tasks to recruiters.
TalentTrack costs AUD 59 per month per team.
No free trial or discount is offered in this fictional demo.
```

#### Prepare this extra source

Save source, open View passages and click Prepare for search. Wait until all its passages show prepared. If this source/version already exists with different text, use a new version such as v2. These prices are fictional demo values, not real commercial offers.

#### Optional pricing question after preparation

What is the price of TalentTrack?

Use this question in Search product knowledge to inspect the pricing passage, or as a new simulated reply to test ResponseAgent with the extra source. It should use the exact listed currency, amount and billing unit. Without a prepared pricing source, do not expect a price answer; unsupported replies should hand off to a human.

## What to check on the website

1. Save each profile and refresh the page. Its values should remain saved.
2. Generate an ICP for the selected profile. Check its industries, regions and size against that profile; proposed job roles should be relevant.
3. Run a campaign for one profile first. Live research uses your configured provider allowance; do not run all seven just to test profile saving.
4. Check that selected contacts appear in Leads. Missing company size or conflicting facts may require review instead of automatic approval.
5. For manual outreach, open an approved lead, reload its fit checks, select an eligible qualification and click Generate draft. The business description and notes should be prepared automatically. Check the Business profile brief citation; it should describe the correct product without unsupported pricing or integration claims.
6. Use the ResponseAgent testing feature question for that profile first. It uses the existing business details and does not require an extra source. Then try the separate Retrieval testing question to inspect the prepared business brief.
7. Optionally add and prepare Extra source information to test pricing later. Also check interested, not-interested and unsubscribe outcomes separately. Unsupported questions should hand off to a human rather than invent an answer.

For automatic outreach, enable Prepare sourced outreach drafts when creating the campaign. A previously held Product sources needed draft is not regenerated automatically; generate a new draft after the manual preparation fix. No real messages are sent.

Expand **Product context used** beneath a new outreach or follow-up draft. Check the source business profile, exact retrieved passage text, source/version, and Cited in this draft label. Similarity is a retrieval ranking score, not proof that an answer is correct. Older drafts without a recorded snapshot say so explicitly.
