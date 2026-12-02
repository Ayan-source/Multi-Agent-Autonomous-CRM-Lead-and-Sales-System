import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createWorkflowNodeServices } from "./workflow-nodes.service.ts";
import { createCompanySearchService } from "./company-search.service.ts";
import { createContactSearchService } from "./contact-search.service.ts";
import { createEmailVerificationService } from "./email-verification.service.ts";
import { createKnowledgeRetrievalService } from "./knowledge-retrieval.service.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { AgentToolServices } from "./ai/agent-tools.ts";
import { validateWorkflowState, type SalesWorkflowState } from "./ai/workflow-state.ts";
import { createCampaignCandidatesService } from "./campaign-candidates.service.ts";
import { SearchBudgetError } from "./discovery-budget.service.ts";
import { isSuppressed } from "./suppression.service.ts";

type ToolServiceOptions = {
  companies?: ReturnType<typeof createCompanySearchService>;
  contacts?: ReturnType<typeof createContactSearchService>;
  verification?: ReturnType<typeof createEmailVerificationService>;
  knowledge?: ReturnType<typeof createKnowledgeRetrievalService>;
  automaticSaving?: boolean;
  targetLeadCount?: number;
};
/** No model-supplied owner/profile/ICP IDs are accepted by these closures. */
export function createAgentToolServices(state: SalesWorkflowState, database: () => PrismaClient = getDatabase, options: ToolServiceOptions = {}): AgentToolServices {
  state = validateWorkflowState(state);
  const nodes = createWorkflowNodeServices(database);
  const companies = options.companies ?? createCompanySearchService(database);
  const contacts = options.contacts ?? createContactSearchService(database);
  const verification = options.verification ?? createEmailVerificationService(database);
  const knowledge = options.knowledge ?? createKnowledgeRetrievalService(database);
  async function context() {
    const icpId = await nodes.selectedIcp(state.ownerId, state.profileId, state.icpId);
    if (!icpId) throw new CompanySearchNotFoundError("Select a current ICP before research.");
    return icpId;
  }
  return {
    async findLeads(args) {
      const icpId = await context();
      if (options.automaticSaving) {
        const candidates = await createCampaignCandidatesService(database).inspect(state.ownerId,state.profileId,icpId,Math.min(args.limit!,options.targetLeadCount??3));
        return { leadIds: candidates.selected.filter(row=>!row.stale).map(row=>row.leadId) };
      }
      return { leadIds: await nodes.findLeads(state.ownerId, icpId, args.limit!) };
    },
    async scoreLead(args) {
      const row = await nodes.qualify(state.ownerId, args.leadId!, await context());
      return { qualificationId: row.id, reviewId: row.reviewItem?.id ?? null, score: row.score, category: row.category, uncertain: row.uncertain, gate: row.gate.status };
    },
    async retrieveKnowledge(args) {
      await context();
      const result = await knowledge.retrieveKnowledge(state.ownerId, { profileId: state.profileId, question: args.question, limit: args.limit });
      return { status: result.status, passages: result.passages, sourceUrls: result.passages.map(passage => passage.sourceLocation) };
    },
    async searchCompanies(args) {
      await context();
      const result = await companies.searchForProfile(state.ownerId, state.profileId, args.limit ?? 100, false);
      const saved = [];
      for (const company of result.companies) {
        const prospectId = options.automaticSaving ? (await companies.saveReviewed(state.ownerId,result.id,company.domain,"agent")).id : company.prospectId;
        saved.push({ domain:company.domain,name:company.name,prospectId });
      }
      return { searchId: result.id, source: result.source, companies: saved,
        sourceUrls: ["https://api.hunter.io/v2/discover"], requiresCompanyReview: saved.some(company => !company.prospectId) };
    },
    async findBusinessContacts(args) {
      await context();
      {
        // The durable tool reservation already exists. Count it as this attempt,
        // including a cache read, so a model cannot exceed the user's domain cap.
        const attempts = await database().workflowEvent.findMany({ where: { runId: state.runId, kind: "tool", eventKey: { endsWith: ":started" }, details: { path: ["tool"], equals: "findBusinessContacts" } }, select: { details: true } });
        if (attempts.length > state.contactCompanyLimit) throw new SearchBudgetError("The campaign company-lookup budget is exhausted.");
        const sameCompany = attempts.filter(row => (row.details as { arguments?: { prospectId?: string } }).arguments?.prospectId === args.prospectId);
        if (sameCompany.length > 1) throw new SearchBudgetError("This company was already looked up in this campaign.");
      }
      const result = await contacts.lookup(state.ownerId, args.prospectId!, args.limit ?? 10, false);
      const saved = [];
      const count = state.contactCompanyLimit * 10;
      const alreadySaved = options.automaticSaving ? await database().lead.count({where:{ownerId:state.ownerId,sourceEvidence:{path:["campaignRunId"],equals:state.runId}}}) : 0;
      let remaining = Math.max(0,count-alreadySaved);
      for (const contact of result.contacts) {
        let leadId=contact.leadId;
        if (options.automaticSaving) {
          if (await isSuppressed(database(), state.ownerId, contact.email)) continue;
          if (leadId) {
            const existing = await database().lead.findFirst({ where: { id: leadId, ownerId: state.ownerId }, select: { stage: true, activities: { where: { type: "simulated_contact" }, take: 1, select: { id: true } } } });
            if (!existing || existing.stage !== "new" || existing.activities.length) continue;
          }
        }
        if (options.automaticSaving && !leadId && remaining>0) {
          const savedLead=await contacts.importReviewed(state.ownerId,result.id,contact.email,"agent",state.runId);leadId=savedLead?.id??null;
          if(savedLead)remaining--;
        }
        if (!options.automaticSaving || leadId) saved.push({email:contact.email,leadId,confidence:contact.confidence});
      }
      return { searchId: result.id, source: result.source, contacts: saved,
        sourceUrls: result.contacts.flatMap(contact => contact.sourceEvidence.sources.map(source => source.uri)), requiresContactReview: saved.some(contact => !contact.leadId) };
    },
    async verifyBusinessEmail(args) {
      await context();
      const result = await verification.verify(state.ownerId, args.leadId!, false);
      return { verificationId: result.id, status: result.status, source: result.source, sourceUrls: ["https://api.hunter.io/v2/email-verifier"] };
    },
    async saveCrmActivity(args) {
      await context();
      const leadId = args.leadId!;
      if (!await database().lead.findFirst({ where: { id: leadId, ownerId: state.ownerId }, select: { id: true } })) throw new CompanySearchNotFoundError("Lead not found.");
      const idempotencyKey = createHash("sha256").update(JSON.stringify(["agent-research-v1", state.ownerId, state.runId, leadId])).digest("hex");
      const activity = await database().activity.upsert({ where: { idempotencyKey }, update: {}, create: { leadId, idempotencyKey,
        type: "agent_research", details: { runId: state.runId, event: "research_logged", simulated: false } }, select: { id: true } });
      return { activityId: activity.id };
    },
  };
}
