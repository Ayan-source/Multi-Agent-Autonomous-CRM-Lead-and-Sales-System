/** Fictional, author-written product facts for isolated tests/demos. Not customer data. */
export const knowledgeDemo = [
  {
    sourceName: "StockPilot fictional demo: product overview", version: "demo-v1", sourceLocation: "backend/src/fixtures/knowledge-demo.ts (entry 1)",
    text: "SYNTHETIC DEMO ONLY. StockPilot is a fictional inventory application used to test knowledge retrieval.\n\nIn this fictional scenario, StockPilot tracks stock quantities and lets a shop owner set reorder reminders. It supports CSV inventory exports.\n\nNo pricing, customer results, external integrations, or delivery guarantees have been supplied. Do not claim them.",
  },
  {
    sourceName: "StockPilot fictional demo: messaging guidelines", version: "demo-v1", sourceLocation: "backend/src/fixtures/knowledge-demo.ts (entry 2)",
    text: "SYNTHETIC DEMO ONLY. Drafts may mention only the fictional product capabilities supplied in the demo overview.\n\nDo not invent a recipient's business problems, buying intent, company size, budget, or past relationship. Keep unknown facts unknown.\n\nEvery outreach draft requires human review. This demonstration simulates outreach; these documents do not authorize sending messages.",
  },
] as const;
