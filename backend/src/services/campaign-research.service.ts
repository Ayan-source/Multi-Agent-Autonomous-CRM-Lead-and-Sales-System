import type { PrismaClient } from "../generated/prisma/client.ts";
import { createCampaignCandidatesService } from "./campaign-candidates.service.ts";
import { createAgentTools, type AgentToolServices } from "./ai/agent-tools.ts";
import { createAgentToolServices } from "./agent-tool-services.service.ts";
import { applyWorkflowUpdate, WORKFLOW_LIMITS, type SalesWorkflowState, type SalesWorkflowUpdate } from "./ai/workflow-state.ts";
import type { TextModel } from "./ai/model.ts";
import type { createWorkflowHistory } from "./workflow-history.service.ts";
import { discoveryBudget, searchBudgetLimits, SearchBudgetError } from "./discovery-budget.service.ts";
import { ModelError } from "./ai/model.ts";
import { hunterToolBudget, hunterToolLimits } from "./hunter-budget.service.ts";
import type { AgentToolName } from "../validators/agent-tools.validation.ts";
function patch(state: SalesWorkflowState): SalesWorkflowUpdate { const { ownerId: _o, profileId: _p, runId: _r, version: _v, ...result } = state; return result; }
export function createCampaignResearch(database: () => PrismaClient, model: TextModel | undefined, history: ReturnType<typeof createWorkflowHistory>, targetLeadCount: number, tools?: (state: SalesWorkflowState) => AgentToolServices,includeHunterContact=false) {
    return async (input: SalesWorkflowState): Promise<SalesWorkflowUpdate> => {
        const inspected = await createCampaignCandidatesService(database).inspect(input.ownerId, input.profileId, input.icpId!, targetLeadCount,input.runId,includeHunterContact);
        let state = applyWorkflowUpdate(input, { leadIds: inspected.selected.filter(row => !row.stale).map(row => row.leadId), scores: [], qualificationIds: [], reviewIds: [] });
        const [previous, imported, companiesBudget, contactsBudget] = await Promise.all([
            database().workflowEvent.findMany({ where: { runId: state.runId, kind: "tool", eventKey: { endsWith: ":succeeded" } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 10, select: { details: true } }),
            database().lead.count({ where: { ownerId: state.ownerId, sourceEvidence: { path: ["campaignRunId"], equals: state.runId } } }),
            discoveryBudget(database(), state.ownerId, new Date(), searchBudgetLimits()),
            hunterToolBudget(database(), state.ownerId, "contacts", new Date(), hunterToolLimits("contacts")),
        ]);
        const outcomes = previous.map(row => row.details as {
            tool: string;
            arguments: Record<string, unknown>;
            result?: Record<string, unknown>;
        });
        const prospectIds = outcomes.flatMap(row => Array.isArray(row.result?.prospectIds) ? row.result.prospectIds.filter((id): id is string => typeof id === "string") : []);
        const prospects = await database().prospect.findMany({ where: { ownerId: state.ownerId, OR: [{ sourceSearch: { profileId: state.profileId, icpId: state.icpId } }, { id: { in: prospectIds } }] }, take: 3, orderBy: [{ reviewedAt: "desc" }, { id: "desc" }], select: { id: true, domain: true, name: true, retrievedAt: true } });
        const finish = async (summary: string) => { await history.event(`research-finish:${state.usage.steps}`, "decision", { summary, selectedLeadCount: state.leadIds.length, targetLeadCount }); return { ...patch(state), stage: "find_leads" as const }; };
        const newLeadGoal = includeHunterContact?1:Math.max(1, targetLeadCount - inspected.readyCount);
        if (!includeHunterContact&&inspected.readyCount >= targetLeadCount)
            return finish(`Reusing ${inspected.readyCount} suitable saved leads; no Hunter request is needed.`);
        if (imported >= (includeHunterContact?1:targetLeadCount))
            return finish("The saved-lead goal is reached. Qualification will check the evidence and flag any uncertainty.");
        const shortList = (items: string[]) => items.slice(0, 3).map(value => value.slice(0, 64));
        const resultSummary = (result: Record<string, unknown> | undefined) => result ? Object.fromEntries(Object.entries(result).filter(([key]) => ["searchId", "source", "status", "leadIds", "prospectIds", "companiesCount", "contactsCount", "passagesCount"].includes(key))) : undefined;
        const observation = { goal: { targetLeadCount, hunterContactGoal:includeHunterContact?1:null, remainingNewLeadSlots: Math.max(0, newLeadGoal - imported) }, icp: { targetIndustries: shortList(inspected.icp.targetIndustries), regions: shortList(inspected.icp.regions), companySize: inspected.icp.companySize.slice(0, 100), jobRoles: shortList(inspected.icp.jobRoles) }, businessDescription: inspected.businessDescription.slice(0, 600),
            savedCandidates: inspected.selected.map(row => ({ ...row, facts: Object.fromEntries(Object.entries(row.facts).map(([key, value]) => [key, value?.slice(0, 80) ?? null])) })), readyCount: inspected.readyCount, scanned: inspected.scanned, scanLimitReached: inspected.scanLimitReached,
            companies: prospects.map(row => ({ ...row, name: row.name?.slice(0, 80) ?? null })), previousToolOutcomes: outcomes.slice(-3).map(row => ({ tool: row.tool, arguments: { ...row.arguments, ...(typeof row.arguments.question === "string" ? { question: row.arguments.question.slice(0, 100) } : {}) }, result: resultSummary(row.result) })), budgets: { companySearch: companiesBudget, contacts: contactsBudget },
            instruction: (includeHunterContact?"This search combines saved leads with up to ONE Hunter contact. Suitable saved leads do not replace the Hunter contact slot. Use a company/contact tool to fill that slot when allowance and useful evidence permit. ":"")+"Decide whether suitable fresh saved leads satisfy the goal. Do not reuse an excluded, stale, opted-out or contacted lead. If more evidence is needed, choose an allowed Hunter company or contact tool. Returned companies and contacts are saved automatically with provenance. Use returned IDs and actual outcomes. Do not repeat a completed lookup with the same target. Missing facts remain unknown; finish with a short summary when the goal, allowance or useful evidence is exhausted." };
        const services = (current: SalesWorkflowState) => tools?.(current) ?? createAgentToolServices(current, database, { automaticSaving: true, targetLeadCount: newLeadGoal });
        // Leave model capacity for drafts. Finding leads may finish with partial results rather than overspend.
        if (state.usage.modelCalls >= Math.max(1, WORKFLOW_LIMITS.modelCalls - targetLeadCount))
            return finish("Research stopped at its model allowance; continuing with the saved evidence.");
        if (!model)
            throw new ModelError();
        const allowedTools:AgentToolName[]|undefined=includeHunterContact?["findLeads","searchCompanies","findBusinessContacts","scoreLead","saveCrmActivity"]:undefined;
        const chosen = await history.decision(state, async () => { const set = createAgentTools(state, services(state), event => history.audit(event), true,35000,allowedTools); const decision = await set.select(model, observation); return { decision, state: set.state() }; });
        state = applyWorkflowUpdate(state, { usage: { ...state.usage, modelCalls: chosen.modelCalls } });
        await history.event(`choice:${state.usage.modelCalls}`, "decision", { summary: chosen.decision.reason ?? `Selected ${chosen.decision.tool} using the saved ICP, evidence and remaining allowance.`, tool: chosen.decision.tool });
        if (chosen.decision.tool === "finish")
            return finish(chosen.decision.reason ?? "Research complete; moving to qualification.");
        const toolName = chosen.decision.tool;
        const args = chosen.decision.arguments;
        if (toolName === "findBusinessContacts" && !prospects.some(row => row.id === args.prospectId))
            throw new Error("Choose a company in this campaign's research context.");
        if(includeHunterContact&&toolName==="findBusinessContacts"&&outcomes.some(row=>row.tool==="findBusinessContacts"))return finish("The one permitted contact lookup completed. Continuing with its saved results and suitable existing leads.");
        const repeated = outcomes.some(row => row.tool === toolName && (toolName === "searchCompanies" || JSON.stringify(row.arguments) === JSON.stringify(args)));
        if (repeated)
            return finish("This lookup already completed; reusing its saved results instead of spending allowance again.");
        const set = createAgentTools(state, services(state), event => history.audit(event), true,35000,allowedTools);
        let result;
        try {
            result = await set.tools.find(tool => tool.name === toolName)!.invoke(args);
            state = set.state();
        }
        catch (error) {
            if (error instanceof Error && error.cause instanceof SearchBudgetError) {
                state = applyWorkflowUpdate(set.state(), { stage: "research", errorCode: null });
                return finish("The lookup allowance is exhausted and no matching cache was available. Continuing with the evidence already saved; no extra provider request was made.");
            }
            throw error;
        }
        // Real automatic services save returned evidence. Custom mock services may deliberately require review.
        return { ...patch(state), stage: result.requiresCompanyReview || result.requiresContactReview ? "research_review" : "research" };
    };
}
