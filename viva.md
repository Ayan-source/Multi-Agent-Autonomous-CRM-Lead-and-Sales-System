| Agent | Kaam | LLM ka role |
|---|---|---|
| BusinessProfileAgent | Tumhari business details se ICP banata hai: target industries, regions, company size aur relevant job roles. | Structured JSON mein ICP generate karta hai; backend validate karke save karta hai. |
| LeadFinderAgent | Suitable saved leads reuse karta hai. Research allowed ho tou Hunter tools se companies aur contacts dhoondhta hai; backend results CRM mein save karta hai. | Available facts aur limits dekh kar allowed research tool ya finish karne ka decision leta hai. |
| QualifierAgent | Leads ka ICP se fit check karta hai aur uncertain cases human review ke liye bhejta hai. | Evidence samajhne/prioritize karne mein madad karta hai; final score aur approval rules backend calculate karta hai. |
| OutreachAgent | Product knowledge prepare/retrieve karke lead ke liye personalized outreach draft banata hai. Draft human approval ka wait karta hai. | RAG context se supported subject aur message likhta hai. |
| ResponseAgent | Customer ka simulated reply samajhta hai: interested, not interested, unsubscribe ya unclear. Zaroorat par follow-up draft banata hai. | Reply classify karta hai aur product context se grounded follow-up likhta hai. Unclear cases review mein jaate hain. |
| CRMUpdateAgent | Contact activity, lead stage, opportunity aur opt-out records update karta hai. | Iska main kaam deterministic backend logic hai; database updates ke liye LLM ki zaroorat nahi. |

LangGraph in sabka flow coordinate karta hai: next agent chalana, state save karna, review par pause karna aur decision ke baad resume karna.

Abhi Hunter research aur configured Groq generation live hain; message sending aur customer replies simulated hain.

 Backend score aur decision calculate karta hai:

- Required industry/region mismatch → exclude.
- Important facts missing ya borderline match → human review.
- Rules satisfy hon → outreach ke aglay step ke liye ready.

LLM evidence samajhne ya prioritize karne mein help kar sakta hai; final qualification score LLM apni marzi se nahi banata.



Account
└── Business profile / product
    ├── Description + notes + optional knowledge sources
    ├── ICP version 1
    ├── ICP version 2 ← selected
    └── Campaign uses selected ICP + this profile's knowledge

ICP batata hai “kis ko sell karna hai”. Product knowledge batati hai “kya sell karna hai”.


## Mera likha huwa 
lead finder agent : discovery up to 100 companies hogi, LLM evidence se prioritize karega, aur tumhare company-lookup budget ke andar contacts laaye jayenge.

- CRMUpdateAgent / CRM outcome logic → reply ke mutabiq lead stage, opportunity, follow-up aur opt-out update karta hai


| Tool | Kaam |
|---|---|
| Hunter Discover | ICP ke mutabiq company suggestions |
| Hunter Domain Search | Selected company ke domain se business contacts/emails |
| Hunter Email Verifier | Email verification; available tool hai, har run mein zaroori nahi |
| Groq API | LLM se structured ICP, research decisions, reply intent aur sourced draft generation |

Agents ke 7 callable tools

| Tool | Kaam |
|---|---|
| findLeads | Suitable saved leads dhoondhna |
| searchCompanies | Hunter se companies discover karna |
| findBusinessContacts | Company ke contacts laana |
| verifyBusinessEmail | Email verify karna |
| scoreLead | Deterministic fit score |
| retrieveKnowledge | Product ke relevant passages retrieve karna |
| saveCrmActivity | Validated CRM activity save karna |

Supporting technologies
