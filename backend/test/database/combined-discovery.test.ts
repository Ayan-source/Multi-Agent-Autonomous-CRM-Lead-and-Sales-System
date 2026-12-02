import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { loadTestDatabaseUrl } from "../../src/test-database-config.ts";
import { createWorkflowCheckpointer } from "../../src/services/workflow-checkpoints.service.ts";
import { createWorkflowExecutor } from "../../src/services/workflow-executor.service.ts";
import { createWorkflowsService } from "../../src/services/workflows.service.ts";
import { createAgentToolServices } from "../../src/services/agent-tool-services.service.ts";
import { createCompanySearchService } from "../../src/services/company-search.service.ts";
import { createContactSearchService } from "../../src/services/contact-search.service.ts";
import { mapHunterDomainSearchResponse } from "../../src/integrations/hunter-mapping.ts";
import { buildApp } from "../../src/app.ts";

test("one discovery action combines saved leads with Hunter contacts and exposes saved results through the Leads API",async()=>{
  const db=await openTestDatabase();const suffix=randomUUID();const email=`combined-${suffix}@example.test`;
  const savedDomain=`saved-${suffix}.example.test`;const foundDomain=`found-${suffix}.example.test`;const runId=randomUUID();
  const checkpoints=createWorkflowCheckpointer(loadTestDatabaseUrl(process.env),"salesgenie_graph_test_combined");
  let ownerId="";let companyCalls=0;let contactCalls=0;let modelCalls=0;
  const token="e".repeat(64);
  const store={createUser:async()=>{throw new Error("Unused");},findUser:async()=>null,createSession:async()=>{throw new Error("Unused");},deleteSession:async()=>false,findSessionUser:async(value:unknown)=>value===token?{id:ownerId,email}:null};
  const server=buildApp(store,()=>db).listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  const base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers={Cookie:`salesgenie_session=${token}`};
  try{
    await checkpoints.setup();
    const owner=await db.user.create({data:{email,passwordHash:"unusable"}});ownerId=owner.id;
    const profile=await db.businessProfile.create({data:{ownerId,description:"Synthetic inventory reminders.",targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50"}});
    const icp=await db.icp.create({data:{profileId:profile.id,content:{targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50",jobRoles:["Owner"],rationale:"Synthetic",unknowns:["Intent unknown"]},promptVersion:"test",modelVersion:"test"}});
    await db.businessProfile.update({where:{id:profile.id},data:{selectedIcpId:icp.id}});
    const company=await db.company.create({data:{domain:savedDomain,provider:"synthetic",industry:"Retail",country:"Pakistan",headcount:"11-50"}});
    await db.lead.createMany({data:[1,2,3].map(index=>({ownerId,companyId:company.id,email:`saved${index}@${savedDomain}`,jobTitle:"Owner",provider:"synthetic",retrievedAt:new Date()}))});
    const companies=createCompanySearchService(()=>db,()=>({searchCompanies:async(_criteria,limit)=>{
      companyCalls++;assert.equal(limit,100);
      return{companies:[{provider:"hunter",domain:foundDomain,name:"Synthetic discovered company",industry:null,country:null,headcount:null,sourceEvidence:{endpoint:"discover",domain:foundDomain,organization:"Synthetic discovered company"}}],retrievedAt:new Date().toISOString(),appliedFilters:null,provenance:"live"};
    }}));
    const contacts=createContactSearchService(()=>db,()=>({findBusinessContacts:async(domain,limit)=>{
      contactCalls++;assert.equal(domain,foundDomain);assert.equal(limit,10);
      const retrievedAt=new Date();
      // Both returned contacts should be saved; the run selects at most three candidates.
      const mapped=mapHunterDomainSearchResponse({data:{domain,emails:["owner","extra"].map(name=>({value:`${name}@${domain}`,first_name:"Sam",position:"Owner",confidence:90,type:"personal",sources:[{uri:`https://${domain}/team`}]}))}},retrievedAt);
      assert.ok(mapped.ok);return{domain,contacts:mapped.leads,retrievedAt:retrievedAt.toISOString(),rejectedCount:0};
    }}));
    const model={version:"mock-combined",generate:async(prompt:string)=>{
      modelCalls++;
      const observation=JSON.parse(prompt.split("BEGIN_OBSERVATION_JSON\n")[1].split("\nEND_OBSERVATION_JSON")[0]);
      assert.equal(observation.savedCandidates.length,2);assert.equal(observation.goal.hunterContactGoal,3);
      assert.match(observation.instruction,/do not replace the Hunter contact slot/);
      return JSON.stringify(observation.companies.length?{tool:"findBusinessContacts",arguments:{prospectId:observation.companies[0].id,limit:10},reason:"Exploratory lookup; company status and fit facts remain unknown."}:{tool:"searchCompanies",arguments:{limit:100}});
    }};
    const workflows=createWorkflowsService(()=>db);
    const input={requestId:runId,profileId:profile.id,icpId:icp.id,autonomous:true,allowExternalResearch:true,prepareOutreach:false,targetLeadCount:3,includeHunterContact:true};
    await workflows.start(ownerId,input);
    const executor=createWorkflowExecutor(()=>db,checkpoints,{model,tools:state=>createAgentToolServices(state,()=>db,{companies,contacts,automaticSaving:true,targetLeadCount:1})});
    await executor.execute(runId);
    const run=await workflows.detail(ownerId,runId);
    assert.equal(run.state.stage,"fit_review",JSON.stringify(run));assert.equal(run.state.leadIds.length,3);
    assert.equal(companyCalls,1);assert.equal(contactCalls,1);assert.equal(modelCalls,2);
    const found=await db.lead.findFirstOrThrow({where:{ownerId,email:`owner@${foundDomain}`}});
    assert.equal(await db.lead.count({where:{ownerId,id:{in:run.state.leadIds},provider:"hunter"}}),1);
    assert.equal(await db.lead.count({where:{ownerId,id:{in:run.state.leadIds},provider:"synthetic"}}),2);
    const search=await contacts.latest(ownerId,(await db.prospect.findFirstOrThrow({where:{ownerId,domain:foundDomain}})).id);
    assert.ok(search);assert.ok(await contacts.importReviewed(ownerId,search.id,`extra@${foundDomain}`,"agent",runId));
    const response=await fetch(`${base}/leads?limit=20`,{headers});assert.equal(response.status,200);
    const saved=(await response.json()).leads as {id:string}[];
    assert.equal(saved.length,5);assert.ok(saved.some(lead=>lead.id===found.id));
    const detail=await fetch(`${base}/leads/${found.id}`,{headers});assert.equal(detail.status,200);assert.equal((await detail.json()).lead.email,found.email);
    assert.equal(await executor.execute(runId),false);assert.equal(contactCalls,1);
  }finally{
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    await checkpoints.deleteThread(runId);await checkpoints.end();
    await db.user.deleteMany({where:{email}});await db.company.deleteMany({where:{domain:{in:[savedDomain,foundDomain]}}});await db.$disconnect();
  }
});
