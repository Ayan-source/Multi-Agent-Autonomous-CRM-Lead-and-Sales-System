import type { PrismaClient, Prisma } from "../generated/prisma/client.ts";
import type { AgentToolEvent, AgentToolResult } from "./ai/agent-tools.ts";
import { agentResearchDecision } from "../validators/agent-tools.validation.ts";
import type { SalesWorkflowState } from "./ai/workflow-state.ts";

export function createWorkflowHistory(database: () => PrismaClient, runId: string, ownerId: string, leaseToken: string) {
  async function ownedRun() {
    if (!await database().workflowRun.findFirst({ where: { id: runId, ownerId, status: "running", leaseToken, leaseUntil: { gt: new Date() } }, select: { id: true } })) throw new Error("Workflow lease is unavailable.");
  }
  async function event(key: string, kind: string, details: unknown) {
    await ownedRun();
    return database().workflowEvent.upsert({ where: { runId_eventKey: { runId, eventKey: key } }, update: {}, create: { runId, eventKey: key, kind, details: JSON.parse(JSON.stringify(details)) as Prisma.InputJsonValue } });
  }
  return {
    event,
    async audit(value: AgentToolEvent) {
      await ownedRun();
      if (value.status === "started") {
        const existing = await database().workflowEvent.findUnique({ where: { runId_eventKey: { runId, eventKey: `${value.callId}:started` } } });
        if (existing) {
          const original = existing.details as unknown as AgentToolEvent;
          if (original.tool !== value.tool || JSON.stringify(original.arguments) !== JSON.stringify(value.arguments)) throw new Error("Mismatched tool retry.");
          const succeeded = await database().workflowEvent.findUnique({ where: { runId_eventKey: { runId, eventKey: `${value.callId}:succeeded` } } });
          if (!succeeded) throw new Error("Previous tool attempt is incomplete; automatic retry is blocked.");
          const saved = succeeded.details as unknown as AgentToolEvent;
          // Replay references only; never repeat an external request after an uncertain crash.
          return { replay: { ...saved.result, requiresCompanyReview: saved.result?.requiresCompanyReview ?? value.tool === "searchCompanies", requiresContactReview: saved.result?.requiresContactReview ?? value.tool === "findBusinessContacts" } as AgentToolResult };
        }
        // A unique key reserves the real call before provider use. Do not upsert a reservation.
        await database().workflowEvent.create({ data: { runId, eventKey: `${value.callId}:started`, kind: "tool", details: JSON.parse(JSON.stringify(value)) } });
      } else await event(`${value.callId}:${value.status}`, "tool", value);
    },
    async decision(state: SalesWorkflowState, select: () => Promise<{ decision: ReturnType<typeof agentResearchDecision>; state: SalesWorkflowState }>) {
      await ownedRun();
      const key = `decision:${state.usage.modelCalls + 1}`;
      const saved = await database().workflowEvent.findUnique({ where: { runId_eventKey: { runId, eventKey: key } } });
      if (saved) {
        const details = saved.details as { decision: unknown; modelCalls: number };
        return { decision: agentResearchDecision(JSON.stringify(details.decision)), modelCalls: details.modelCalls };
      }
      // Reserve model use separately; after a crash without a saved decision we fail instead of calling again.
      const reservation = await database().workflowEvent.findUnique({ where: { runId_eventKey: { runId, eventKey: `${key}:started` } } });
      if (reservation) throw new Error("Previous model attempt has no saved result.");
      await database().workflowEvent.create({ data: { runId, eventKey: `${key}:started`, kind: "model", details: { status: "started", modelCalls: state.usage.modelCalls + 1 } } });
      const result = await select();
      await event(key, "model", { decision: result.decision, modelCalls: result.state.usage.modelCalls });
      return { decision: result.decision, modelCalls: result.state.usage.modelCalls };
    },
  };
}
