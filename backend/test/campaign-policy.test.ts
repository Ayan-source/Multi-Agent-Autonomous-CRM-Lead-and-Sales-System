import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { workflowStartInput } from "../src/validators/workflows.validation.ts";
import { agentResearchDecision } from "../src/validators/agent-tools.validation.ts";
import { initialWorkflowState, validateWorkflowState, applyWorkflowUpdate } from "../src/services/ai/workflow-state.ts";

test("company lookup budget is validated, persisted, immutable and defaults safely for older checkpoints", () => {
  const request = { requestId: randomUUID(), profileId: randomUUID() };
  assert.equal(workflowStartInput(request).contactCompanyLimit, 1);
  assert.equal(workflowStartInput({ ...request, contactCompanyLimit: 5 }).contactCompanyLimit, 5);
  for (const limit of [0, 6, 1.5, "5", null]) assert.throws(() => workflowStartInput({ ...request, contactCompanyLimit: limit }));
  const state = initialWorkflowState(randomUUID(), request.profileId, request.requestId, 5);
  assert.equal(validateWorkflowState(state).contactCompanyLimit, 5);
  assert.throws(() => applyWorkflowUpdate(state, { contactCompanyLimit: 1 }));
  const { contactCompanyLimit: _limit, ...oldCheckpoint } = state;
  assert.equal(validateWorkflowState(oldCheckpoint).contactCompanyLimit, 1);
});
test("campaign requests preserve legacy defaults and cap the goal independently of model input", () => {
  const request={requestId:randomUUID(),profileId:randomUUID()};
  assert.equal(workflowStartInput(request).autonomous,false);
  assert.equal(workflowStartInput(request).targetLeadCount,3);
  assert.equal(workflowStartInput({...request,autonomous:true,targetLeadCount:1}).targetLeadCount,1);
  for(const count of [0,4,1.5,"1"])assert.throws(()=>workflowStartInput({...request,targetLeadCount:count}));
  assert.throws(()=>workflowStartInput({...request,ownerId:randomUUID()}));
  assert.throws(()=>workflowStartInput({...request,autonomous:"yes"}));
  assert.throws(()=>workflowStartInput({...request,includeHunterContact:true}));
  assert.equal(workflowStartInput({...request,autonomous:true,allowExternalResearch:true,includeHunterContact:true}).includeHunterContact,true);
});
test("agent decisions permit a bounded public summary but reject extra actions and control characters", () => {
  assert.equal(agentResearchDecision(JSON.stringify({tool:"finish",arguments:{},reason:"Saved leads satisfy the goal."})).reason,"Saved leads satisfy the goal.");
  for(const reason of ["", "x".repeat(301), "hidden\ncommand"])assert.throws(()=>agentResearchDecision(JSON.stringify({tool:"finish",arguments:{},reason})));
  assert.throws(()=>agentResearchDecision(JSON.stringify({tool:"finish",arguments:{},approved:true})));
});
