import { StateGraph, START, END, interrupt, type BaseCheckpointSaver } from "@langchain/langgraph";
import { WorkflowState, applyWorkflowUpdate, consumeWorkflowBudget, validateWorkflowState, type SalesWorkflowState, type SalesWorkflowUpdate } from "./workflow-state.ts";
import { createWorkflowNodes, type WorkflowNodeServices } from "../workflow-nodes.service.ts";
import { createEngagementNodes, type EngagementServices } from "../workflow-engagement.service.ts";

export type ResearchNode = (state: SalesWorkflowState) => Promise<SalesWorkflowUpdate>;
export function buildSalesGraph(services: WorkflowNodeServices, checkpointer: BaseCheckpointSaver, research?: ResearchNode, engagement?: EngagementServices) {
  const nodes = createWorkflowNodes(services);
  const engagementNodes = engagement ? createEngagementNodes(engagement) : null;
  const route = (state: SalesWorkflowState) => {
    if (state.stage === "failed" || state.stage === "completed") return END;
    if (state.stage === "draft_ready") return engagement ? "outreach_node" : END;
    if (["icp_review", "fit_review", "research_review", "draft_review", "awaiting_reply", "reply_review", "followup_draft_review"].includes(state.stage)) return "review";
    if(state.stage==="followup_simulate")return "followup_contact_node";
    if (state.stage === "simulate") return "simulate_node";
    if (state.stage === "response") return "response_node";
    if (state.stage === "crm_update") return "crm_node";
    if (state.stage === "research") return "research_node";
    if (state.stage === "find_leads") return "find_node";
    if (state.stage === "qualify") return "qualify_node";
    return END;
  };
  const paths = ["review", "research_node", "find_node", "qualify_node", "outreach_node", "simulate_node", "response_node", "crm_node", "followup_contact_node", END] as const;
  return new StateGraph(WorkflowState)
    .addNode("icp_node", async input => {
      const result = applyWorkflowUpdate(input, await nodes.icp(input));
      return { ...awaitableUpdate(result), ...(research && result.stage === "find_leads" ? { stage: "research" as const } : {}) };
    })
    .addNode("find_node", nodes.find_leads)
    .addNode("qualify_node", nodes.qualify)
    .addNode("outreach_node", async state => engagementNodes ? engagementNodes.outreach(state) : { stage: "completed" as const })
    .addNode("simulate_node", async state => engagementNodes ? engagementNodes.simulate(state) : { stage: "completed" as const })
    .addNode("response_node", async state => engagementNodes ? engagementNodes.response(state) : { stage: "completed" as const })
    .addNode("crm_node", async state => engagementNodes ? engagementNodes.crm_update(state) : { stage: "completed" as const })
    .addNode("followup_contact_node",async state=>{
      const result=engagementNodes?await engagementNodes.simulate(state):{stage:"completed" as const};
      // One reviewed follow-up per saved reply in this prototype; no unbounded conversation loop.
      return {...result,stage:result.stage==="draft_review"?"followup_draft_review" as const:result.stage==="failed"?"failed" as const:"completed" as const};
    })
    .addNode("research_node", async input => {
      if (!research) return { stage: "find_leads" as const };
      const state = consumeWorkflowBudget(input, "steps");
      if (state.stage === "failed") return awaitableUpdate(state);
      return awaitableUpdate(applyWorkflowUpdate(state, await research(state)));
    })
    .addNode("review", async input => {
      const state = validateWorkflowState(input);
      const approvedToRecheck = interrupt({ stage: state.stage, reviewIds: state.reviewIds, profileId: state.profileId });
      if (approvedToRecheck !== true) throw new Error("Invalid resume instruction.");
      if (state.stage === "draft_review") return { stage: "simulate" as const };
      if(state.stage==="followup_draft_review")return {stage:"followup_simulate" as const};
      if (state.stage === "awaiting_reply" || state.stage === "reply_review") return { stage: "response" as const };
      if (state.stage === "fit_review") return nodes.qualify(state);
      if (state.stage === "icp_review") {
        const next = applyWorkflowUpdate(state, await nodes.icp(state));
        return { ...awaitableUpdate(next), ...(research && next.stage === "find_leads" ? { stage: "research" as const } : {}) };
      }
      return { stage: research ? "research" as const : "find_leads" as const };
    })
    .addEdge(START, "icp_node")
    .addConditionalEdges("icp_node", route, [...paths])
    .addConditionalEdges("find_node", route, [...paths])
    .addConditionalEdges("qualify_node", route, [...paths])
    .addConditionalEdges("research_node", route, [...paths])
    .addConditionalEdges("review", route, [...paths])
    .addConditionalEdges("outreach_node", route, [...paths])
    .addConditionalEdges("simulate_node", route, [...paths])
    .addConditionalEdges("response_node", route, [...paths])
    .addConditionalEdges("crm_node", route, [...paths])
    .addConditionalEdges("followup_contact_node",route,[...paths])
    .compile({ checkpointer });
}
function awaitableUpdate(state: SalesWorkflowState): SalesWorkflowUpdate {
  const { ownerId: _owner, profileId: _profile, runId: _run, version: _version, ...update } = state;
  return update;
}
