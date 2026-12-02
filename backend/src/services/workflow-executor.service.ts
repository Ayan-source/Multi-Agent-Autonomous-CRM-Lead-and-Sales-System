import { randomUUID } from "node:crypto";
import { Command } from "@langchain/langgraph";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import type { PrismaClient, Prisma } from "../generated/prisma/client.ts";
import { createWorkflowNodeServices } from "./workflow-nodes.service.ts";
import { createWorkflowHistory } from "./workflow-history.service.ts";
import { buildSalesGraph } from "./ai/sales-graph.ts";
import { applyWorkflowUpdate, validateWorkflowState, type SalesWorkflowState, type SalesWorkflowUpdate } from "./ai/workflow-state.ts";
import { createAgentTools, AgentDecisionError, type AgentToolServices } from "./ai/agent-tools.ts";
import { createAgentToolServices } from "./agent-tool-services.service.ts";
import { ModelError, type TextModel } from "./ai/model.ts";
import { createEngagementServices, type EngagementServices } from "./workflow-engagement.service.ts";
import type { KnowledgeEmbeddings } from "./ai/embeddings.ts";
import { createCampaignCandidatesService } from "./campaign-candidates.service.ts";
import { createCampaignResearch } from "./campaign-research.service.ts";
import { resumeReadyCampaign } from "./campaign-resume.service.ts";

const asJson = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
type ExecutorOptions = { model?: TextModel; tools?: (state: SalesWorkflowState) => AgentToolServices; engagement?: EngagementServices; embeddings?: () => KnowledgeEmbeddings };
export function createWorkflowExecutor(database: () => PrismaClient, checkpointer: BaseCheckpointSaver, options: ExecutorOptions = {}) {
  return {
    async execute(runId: string) {
      const leaseToken = randomUUID(); const now = new Date();
      const claimed = await database().workflowRun.updateMany({ where: { id: runId, OR: [{ status: "queued", leaseToken: null }, { status: "running", leaseUntil: { lt: now } }] },
        data: { status: "running", leaseToken, leaseUntil: new Date(now.getTime() + 60000) } });
      if (!claimed.count) return false;
      const row = await database().workflowRun.findUniqueOrThrow({ where: { id: runId } });
      const history = createWorkflowHistory(database, runId, row.ownerId, leaseToken);
      const heartbeat = setInterval(() => {
        void database().workflowRun.updateMany({ where: { id: runId, status: "running", leaseToken }, data: { leaseUntil: new Date(Date.now() + 60000) } }).catch(() => {});
      }, 10000);
      heartbeat.unref();
      try {
        const initial = validateWorkflowState(row.state);
        if (initial.runId !== row.id || initial.ownerId !== row.ownerId || initial.profileId !== row.profileId) throw new Error("Invalid saved workflow identity.");
        const services = createWorkflowNodeServices(database);
        if(row.autonomous)services.findLeads=async(ownerId,icpId,limit)=>(await createCampaignCandidatesService(database).inspect(ownerId,row.profileId,icpId,Math.min(limit,row.targetLeadCount),row.id,row.includeHunterContact)).selected.filter(candidate=>!candidate.stale).map(candidate=>candidate.leadId);
        const research = row.allowExternalResearch ? async (state: SalesWorkflowState) => {
          if (!options.model) throw new ModelError();
          const candidates = await services.findLeads(state.ownerId, state.icpId!, 3);
          state = applyWorkflowUpdate(state, { leadIds: candidates, scores: [], qualificationIds: [], reviewIds: [] });
          const lookups = await database().workflowEvent.count({ where: { runId: state.runId, kind: "tool", eventKey: { endsWith: ":started" }, details: { path: ["tool"], equals: "findBusinessContacts" } } });
          if (lookups >= state.contactCompanyLimit) {
            await history.event(`company-budget:${state.usage.steps}`, "decision", { summary: "The campaign company-lookup budget is complete. Continuing with saved evidence." });
            return { ...stateUpdate(state), stage: "find_leads" as const };
          }
          const ownedProspects = await database().prospect.findMany({ where: { ownerId: state.ownerId }, take: 3, orderBy: [{ reviewedAt: "desc" }, { id: "desc" }], select: { id: true, domain: true } });
          const companySearch = await database().companySearch.findFirst({ where: { ownerId: state.ownerId, profileId: state.profileId, icpId: state.icpId }, orderBy: [{ retrievedAt: "desc" }, { id: "desc" }], select: { id: true } });
          const observation = { leadIds: state.leadIds, reviewedCompanies: ownedProspects, savedCompanySearchId: companySearch?.id ?? null,
            instruction: "If there are saved leads, finish research to qualify them. Otherwise research companies or contacts. Never invent or automatically import a contact." };
          const chosen = await history.decision(state, async () => {
            const set = createAgentTools(state, options.tools?.(state) ?? createAgentToolServices(state, database), event => history.audit(event), true);
            const decision = await set.select(options.model!, observation);
            return { decision, state: set.state() };
          });
          state = applyWorkflowUpdate(state, { usage: { ...state.usage, modelCalls: chosen.modelCalls } });
          if (chosen.decision.tool === "finish") return { ...stateUpdate(state), stage: "find_leads" as const };
          const set = createAgentTools(state, options.tools?.(state) ?? createAgentToolServices(state, database), event => history.audit(event), true);
          const selected = set.tools.find(tool => tool.name === chosen.decision.tool)!;
          const result = await selected.invoke(chosen.decision.arguments);
          state = set.state();
          return { ...stateUpdate(state), stage: result.requiresCompanyReview || result.requiresContactReview ? "research_review" as const : "research" as const };
        } : undefined;
        const activeResearch = row.autonomous && row.allowExternalResearch
          ? createCampaignResearch(database,options.model,history,row.targetLeadCount,options.tools,row.includeHunterContact)
          : research;
        const graph = buildSalesGraph(services, checkpointer, activeResearch, row.prepareOutreach ? options.engagement ?? createEngagementServices(database, options.model, options.embeddings,row.autonomous) : undefined);
        const config = { configurable: { thread_id: runId }, recursionLimit: 80 };
        let snapshot = await graph.getState(config);
        const hasCheckpoint = Boolean((snapshot.values as Partial<SalesWorkflowState>).runId);
        const paused = snapshot.tasks.some(task => task.interrupts?.length);
        if (hasCheckpoint && paused && validateWorkflowState(snapshot.values).resumeCount >= row.resumeVersion) {
          // Recovery of a paused checkpoint must not supply an invented human decision.
        } else {
          const input = !hasCheckpoint ? initial : paused ? new Command<unknown, SalesWorkflowUpdate, "review">({ resume: true, update: { resumeCount: row.resumeVersion } }) : null;
          // Streaming updates mirrors compact progress after each durable node step.
          for await (const update of await graph.stream(input, { ...config, streamMode: "updates" })) {
            for (const [node, patch] of Object.entries(update)) {
              if (node === "__interrupt__") continue;
              snapshot = await graph.getState(config);
              const values = snapshot.values as Partial<SalesWorkflowState>;
              if (!values.runId) continue;
              const state = validateWorkflowState(values);
              const changed = await database().workflowRun.updateMany({ where: { id: runId, status: "running", leaseToken, leaseUntil: { gt: new Date() } }, data: { state: asJson(state) } });
              if (!changed.count) throw new Error("Workflow lease was lost.");
              await history.event(`node:${state.usage.steps}:${node}:${state.resumeCount}`, "node", { node, stage: state.stage, usage: state.usage });
            }
          }
        }
        snapshot = await graph.getState(config);
        const final = validateWorkflowState(snapshot.values);
        const status = final.stage === "failed" ? "failed" : snapshot.tasks.some(task => task.interrupts?.length) ? "paused" : "completed";
        await history.event(`status:${row.resumeVersion}:${status}`, "run", { status, stage: final.stage, errorCode: final.errorCode });
        await database().workflowRun.updateMany({ where: { id: runId, leaseToken }, data: { status, state: asJson(final), errorCode: final.errorCode, leaseToken: null, leaseUntil: null } });
      } catch (error) {
        const errorCode = error instanceof ModelError ? error.code : error instanceof AgentDecisionError ? "invalid_agent_decision" : "workflow_failed";
        const summary = error instanceof ModelError || error instanceof AgentDecisionError ? error.message : "The workflow stopped unexpectedly. Saved results remain available; no automatic provider retry was made.";
        await history.event(`failure:${row.resumeVersion}`, "run", { status: "failed", errorCode, summary }).catch(() => {});
        await database().workflowRun.updateMany({ where: { id: runId, leaseToken }, data: { status: "failed", errorCode, leaseToken: null, leaseUntil: null } });
      } finally { clearInterval(heartbeat); }
      return true;
    },
  };
}
function stateUpdate(state: SalesWorkflowState) {
  const { ownerId: _owner, profileId: _profile, runId: _run, version: _version, ...result } = state;
  return result;
}

/** Polling worker also recovers expired leases left by a terminated process. */
export function startWorkflowWorker(database: () => PrismaClient, executor: ReturnType<typeof createWorkflowExecutor>) {
  let stopped = false; let ticking = false;
  const pending = new Set<Promise<unknown>>();
  let lastResumeCheck=0;let resumeOffset=0;
  async function tick() {
    if (stopped || ticking || pending.size >= 2) return;
    ticking = true;
    try {
      if(Date.now()-lastResumeCheck>5000){
        lastResumeCheck=Date.now();
        const paused=await database().workflowRun.findMany({where:{autonomous:true,status:"paused"},take:10,skip:resumeOffset,orderBy:[{createdAt:"asc"},{id:"asc"}],select:{id:true}});
        resumeOffset=paused.length===10?resumeOffset+10:0;
        for(const row of paused) {
          try { await resumeReadyCampaign(database,row.id); }
          catch { /* One invalid paused campaign must not block other queued work. */ }
        }
      }
      const rows = await database().workflowRun.findMany({ where: { OR: [{ status: "queued" }, { status: "running", leaseUntil: { lt: new Date() } }] },
        take: 2 - pending.size, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
      for (const row of rows) {
        const task = executor.execute(row.id).catch(() => {}).finally(() => pending.delete(task)); pending.add(task);
      }
    } catch { /* Safe API statuses remain available; no connection strings or raw errors are logged. */ }
    finally { ticking = false; }
  }
  const timer = setInterval(() => void tick(), 2000); timer.unref(); void tick();
  return { async stop() { stopped = true; clearInterval(timer); await Promise.allSettled(pending); } };
}
