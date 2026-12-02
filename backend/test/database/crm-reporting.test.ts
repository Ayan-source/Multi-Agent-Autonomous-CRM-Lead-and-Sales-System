import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { buildApp } from "../../src/app.ts";
import { openTestDatabase } from "../../src/test-database.ts";
import { createQualificationsService } from "../../src/services/qualifications.service.ts";
import { persistResponseOutcome } from "../../src/services/crm-update.service.ts";
import { suppressionHash } from "../../src/services/suppression.service.ts";
import { initialWorkflowState } from "../../src/services/ai/workflow-state.ts";

test("reporting isolates owners, counts distinct contacts, paginates and labels simulations", async () => {
  const db = await openTestDatabase();
  const suffix = randomUUID();
  const owner = await db.user.create({ data: { email: `report-${suffix}@example.test`, passwordHash: "unusable" } });
  const other = await db.user.create({ data: { email: `other-report-${suffix}@example.test`, passwordHash: "unusable" } });
  let actor = owner.id;
  const dashboardDomain=`dashboard-${suffix}.example.test`;
  const token = "e".repeat(64);
  const server = buildApp({ createUser: async () => { throw new Error("unused"); }, findUser: async () => null, createSession: async () => { throw new Error("unused"); }, deleteSession: async () => false, findSessionUser: async value => value === token ? { id: actor, email: owner.email } : null }, () => db).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const request = (path: string) => fetch(base + path, { headers: { Cookie: `salesgenie_session=${token}` } });
  try {
    const lead = await db.lead.create({ data: { ownerId: owner.id, provider: "synthetic", email: `contact-${suffix}@example.test` } });
    await db.lead.create({ data: { ownerId: other.id, provider: "synthetic", email: `private-${suffix}@example.test` } });
    const at = new Date("2026-01-01T00:00:00Z");
    await db.activity.createMany({ data: [0,1,2].map(i => ({ leadId: lead.id, type: i === 2 ? "agent_research" : "simulated_contact", details: { simulated: i !== 2, secretNote: "must-not-leak" }, idempotencyKey: `report:${suffix}:${i}`, createdAt: new Date(at.getTime()+i*1000) })) });
    assert.equal((await fetch(base + "/dashboard/summary")).status, 401);
    assert.equal((await fetch(base + `/leads/${lead.id}/activities`)).status, 401);
    assert.equal((await request("/dashboard/summary?ownerId="+other.id)).status, 400);
    const { summary } = await (await request("/dashboard/summary")).json();
    assert.equal(summary.leads, 1); assert.equal(summary.contacted, 1);
    for (const key of ["qualified","replied","responses","opportunities","fitReviews","replyReviews","draftReviews","activeWorkflows","suppressed"]) assert.equal(summary[key], 0, key);
    assert.equal(summary.simulatedOutreach, true);
    const first = await (await request(`/leads/${lead.id}/activities?limit=2`)).json();
    assert.equal(first.events.length, 2); assert.equal(first.nextOffset, 2);
    assert.equal(first.events[0].type, "agent_research"); assert.equal(first.events[1].simulated, true);
    assert.doesNotMatch(JSON.stringify(first), /must-not-leak/);
    const second = await (await request(`/leads/${lead.id}/activities?limit=2&offset=2`)).json();
    assert.equal(second.events.length, 1); assert.equal(second.nextOffset, null);
    assert.ok(new Date(first.events[1].at).getTime() > new Date(second.events[0].at).getTime());
    for (const query of ["limit=51", "offset=500", "limit=50&offset=499", "ownerId="+owner.id]) assert.equal((await request(`/leads/${lead.id}/activities?${query}`)).status, 400);
    actor = other.id;
    assert.equal((await request(`/leads/${lead.id}/activities`)).status, 404);
    const isolated = (await (await request("/dashboard/summary")).json()).summary;
    assert.equal(isolated.leads, 1); assert.equal(isolated.contacted, 0);
    actor=owner.id;
    const profile=await db.businessProfile.create({data:{ownerId:owner.id,description:"Inventory software",targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50"}});
    const icp=await db.icp.create({data:{profileId:profile.id,content:{targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50",jobRoles:["Owner"],rationale:"Supplied",unknowns:["Intent unknown"]},modelVersion:"test",promptVersion:"test"}});
    await db.businessProfile.update({where:{id:profile.id},data:{selectedIcpId:icp.id}});
    const company=await db.company.create({data:{domain:dashboardDomain,provider:"synthetic",industry:"Retail",country:"Pakistan",headcount:"11-50"}});
    const qualifiedLead=await db.lead.create({data:{ownerId:owner.id,email:`qualified-${suffix}@example.test`,provider:"synthetic",companyId:company.id,jobTitle:"Owner"}});
    const qualification=await createQualificationsService(()=>db).qualify(owner.id,qualifiedLead.id,icp.id);
    const activity=await db.activity.findFirstOrThrow({where:{leadId:lead.id,type:"simulated_contact"}});
    const response=await db.leadResponse.create({data:{ownerId:owner.id,leadId:lead.id,activityId:activity.id,requestId:randomUUID(),inputHash:"a".repeat(64),emailHash:suppressionHash(lead.email),text:"Interested",classification:"interested"}});
    await db.$transaction(async tx=>{await persistResponseOutcome(tx,response);});
    await db.outreachDraft.create({data:{ownerId:owner.id,leadId:qualifiedLead.id,qualificationId:qualification.id,requestId:randomUUID(),status:"pending_review",sourceFingerprint:"b".repeat(64),qualificationFingerprint:qualification.fingerprint,grounding:{status:"supported"},promptVersion:"test"}});
    for(const status of ["queued","completed"]){const state=initialWorkflowState(owner.id,profile.id);await db.workflowRun.create({data:{id:state.runId,ownerId:owner.id,profileId:profile.id,status,state}});}
    const totals=(await (await request("/dashboard/summary")).json()).summary;
    for(const [filter,key,expectedId] of [["qualified","qualified",qualifiedLead.id],["contacted","contacted",lead.id],["replied","replied",lead.id],["opportunities","opportunities",lead.id]]){
      const result=await request(`/leads?filter=${filter}`);assert.equal(result.status,200);
      const rows=(await result.json()).leads;assert.equal(rows.length,totals[key]);assert.deepEqual(rows.map((row:{id:string})=>row.id),[expectedId]);
    }
    const queue=(await (await request("/outreach-drafts/reviews")).json()).drafts;
    assert.equal(queue.length,totals.draftReviews);assert.equal(queue[0].lead.id,qualifiedLead.id);
    const active=(await (await request("/workflows?status=active")).json()).runs;
    assert.equal(active.length,totals.activeWorkflows);assert.equal(active[0].status,"queued");
    assert.equal((await request("/leads?filter=unknown")).status,400);
    assert.equal((await request(`/leads?filter=qualified&ownerId=${other.id}`)).status,400);
    assert.equal((await request("/workflows?status=bad")).status,400);
    await db.lead.update({where:{id:qualifiedLead.id},data:{jobTitle:"Changed role"}});
    assert.equal((await (await request("/dashboard/summary")).json()).summary.qualified,0);
    assert.equal((await (await request("/leads?filter=qualified")).json()).leads.length,0);
    actor=other.id;
    for(const filter of ["qualified","contacted","replied","opportunities"])assert.equal((await (await request(`/leads?filter=${filter}`)).json()).leads.length,0);
    assert.equal((await (await request("/outreach-drafts/reviews")).json()).drafts.length,0);
    assert.equal((await (await request("/workflows?status=active")).json()).runs.length,0);

  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.user.deleteMany({ where: { id: { in: [owner.id,other.id] } } });
    await db.company.deleteMany({where:{domain:dashboardDomain}});
    await db.$disconnect();
  }
});
