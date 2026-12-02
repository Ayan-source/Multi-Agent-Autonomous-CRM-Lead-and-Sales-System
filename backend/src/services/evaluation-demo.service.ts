import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getDatabase } from "../database.ts";
import { createUser } from "./users.service.ts";
import { verifyPassword } from "./passwords.service.ts";
import { demoId } from "./demo-seed.service.ts";
import { configuredGroqModel } from "./ai/groq.ts";
import { ModelError, type TextModel } from "./ai/model.ts";
import { createIcpService } from "./icp.service.ts";
import { createWorkflowsService } from "./workflows.service.ts";
import { createWorkflowCheckpointer } from "./workflow-checkpoints.service.ts";
import { createWorkflowExecutor } from "./workflow-executor.service.ts";
import { createReviewsService } from "./reviews.service.ts";
import { createOutreachDraftsService, outreachKnowledgeQuestion, OutreachConflictError } from "./outreach-drafts.service.ts";
import { resumeReadyCampaign } from "./campaign-resume.service.ts";
import { createResponsesService } from "./responses.service.ts";
import { getKnowledgeEmbeddings } from "./ai/embeddings.ts";
import { buildApp } from "../app.ts";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { createCampaignKnowledgeService } from "./campaign-knowledge.service.ts";
import { createKnowledgeRetrievalService } from "./knowledge-retrieval.service.ts";
import { loadLeadEvaluation } from "./lead-evaluation.service.ts";
import { validateWorkflowState } from "./ai/workflow-state.ts";
import { createSimulatedContactService } from "./simulated-contact.service.ts";

const privateDirectory=fileURLToPath(new URL(import.meta.url.includes("/dist/src/")?"../../../evaluation/private/":"../../evaluation/private/",import.meta.url));
const statePath=privateDirectory+"live-demo-state.json";
const primaryEmail="evaluation.demo@example.test";
const secondaryEmail="evaluation.other@example.test";
type State={ownerId:string;otherOwnerId:string;profileId:string;icpId?:string;runId?:string;previousRunIds?:string[];modelAttempts:number;modelVersion?:string;attempts:Record<string,{status:string;startedAt:string;finishedAt?:string;result?:unknown;error?:string}>};
const readState=()=>JSON.parse(readFileSync(statePath,"utf8")) as State;
const save=(state:State)=>writeFileSync(statePath,JSON.stringify(state,null,2)+"\n");
export class EvaluationDemoError extends Error {}
function liveModel(state:State):TextModel{
  const model=configuredGroqModel();if(!model)throw new ModelError();
  return {version:model.version,generate:async(prompt,signal)=>{
    if(state.modelAttempts>=12)throw new EvaluationDemoError("The evaluation's twelve model-attempt ceiling is reached. Do not retry automatically.");
    state.modelAttempts++;state.modelVersion=model.version;save(state);
    return model.generate(prompt,signal);
  }};
}
async function drive(state:State){
  const db=getDatabase();const checkpoints=createWorkflowCheckpointer(process.env.DATABASE_URL!);
  try{
    await checkpoints.setup();
    await createWorkflowExecutor(()=>db,checkpoints,{model:liveModel(state)}).execute(state.runId!);
    let run=await createWorkflowsService(()=>db).detail(state.ownerId,state.runId!);
    const deadline=Date.now()+120000;
    while(["queued","running"].includes(run.status)&&Date.now()<deadline){
      await new Promise(resolve=>setTimeout(resolve,2000));
      run=await createWorkflowsService(()=>db).detail(state.ownerId,state.runId!);
    }
    if(run.status==="queued"||run.status==="running")throw new EvaluationDemoError("Another worker is still executing this run. Inspect it before retrying this stage.");
    if(run.status==="failed")throw new EvaluationDemoError(`The saved workflow stopped with ${run.errorCode}. Inspect agent activity; no automatic live retry was made.`);
    return run;
  }finally{await checkpoints.end();}
}
export async function runEvaluationDemo(stage:string,retry=false){
  const db=getDatabase();mkdirSync(privateDirectory,{recursive:true});
  if(stage==="setup"){
    if(existsSync(statePath))return {stage,status:"already prepared",...readState(),attempts:undefined};
    const accounts=[{email:primaryEmail,password:"SalesGenieDemo!2026Primary"},{email:secondaryEmail,password:"SalesGenieDemo!2026Other"}];
    const users=[];
    for(const account of accounts){
      const existing=await db.user.findUnique({where:{email:account.email}});
      if(existing&&!await verifyPassword(account.password,existing.passwordHash))throw new EvaluationDemoError("A demo email already exists with different credentials. Do not overwrite that account.");
      users.push(await createUser(db,account.email,account.password));
    }
    const rubric=JSON.parse(readFileSync(privateDirectory+"rubric.json","utf8"));
    const profileId=demoId(users[0].id,"real-evaluation-profile-v1");
    await db.businessProfile.upsert({where:{id:profileId},update:{},create:{id:profileId,ownerId:users[0].id,
      description:"EVALUATION DEMO. PipelineDesk is a fictional sales workspace for professional-service firms. It stores business contacts, compares contacts with an ideal customer profile, tracks review decisions and drafts source-cited follow-ups. All messages in this demo are simulated.",
      targetIndustries:rubric.industries,regions:rubric.regions,companySize:rubric.companySize,
      notes:"Product facts: PipelineDesk records contacts and review history, checks fit against a chosen ICP, and drafts follow-ups grounded in saved product notes. Pricing, invoicing, calendar integration and guaranteed sales results are not specified. Buying intent is unknown. The full stated industry and region lists define this evaluation business target. Fictional saved examples are separate from the reserved CSV."}});
    const otherProfile=demoId(users[1].id,"isolation-profile");
    await db.businessProfile.upsert({where:{id:otherProfile},update:{},create:{id:otherProfile,ownerId:users[1].id,description:"SECOND ACCOUNT: owner isolation demonstration. This account must not see the primary account's contacts or business profile.",targetIndustries:["Retail"],regions:["Canada"],companySize:"1-50"}});
    const state:State={ownerId:users[0].id,otherOwnerId:users[1].id,profileId,modelAttempts:0,attempts:{}};save(state);
    return {stage,status:"prepared",accounts:users.map(user=>user.email),profileId,datasetContactsImported:0,liveCalls:0};
  }
  const state=readState();
  if(!["icp","knowledge","research","engagement","verify"].includes(stage))throw new EvaluationDemoError("Use setup, icp, knowledge, research, engagement or verify.");
  if(stage==="verify")return summarize(state);
  const previous=state.attempts[stage];
  if(previous?.status==="succeeded"&&!(stage==="knowledge"&&retry))return {stage,status:"saved result reused; no new live request",result:previous.result};
  if(previous&&!retry)throw new EvaluationDemoError("This stage was already attempted. Check the saved state before an explicit --retry; no automatic provider retry is allowed.");
  if(stage!=="icp"&&!state.icpId)throw new EvaluationDemoError("Run the icp stage first.");
  if(stage==="research"&&!process.env.HUNTER_API_KEY?.trim())throw new EvaluationDemoError("HUNTER_API_KEY is not configured. Set it locally before research.");
  const record={status:"started",startedAt:new Date().toISOString()} as State["attempts"][string];state.attempts[stage]=record;save(state);
  try{
    let result:unknown;
    if(stage==="icp"){
      const profile=await db.businessProfile.findFirstOrThrow({where:{id:state.profileId,ownerId:state.ownerId}});
      const icp=await createIcpService(()=>db,liveModel(state)).generate(profile);
      await createIcpService(()=>db).select(profile.id,icp.id);state.icpId=icp.id;save(state);
      writeFileSync(privateDirectory+"icp.json",JSON.stringify(icp.content,null,2)+"\n");
      const content=icp.content as {targetIndustries:string[];regions:string[];jobRoles:string[]};
      const company=await db.company.upsert({where:{domain:"pipelinedesk-evaluation.example.test"},update:{},create:{domain:"pipelinedesk-evaluation.example.test",name:"Fictional professional-service company",provider:"synthetic",industry:content.targetIndustries[0],country:content.regions[0],headcount:"11-50",sourceEvidence:{synthetic:true,purpose:"Evaluation fixture; not a CSV record"}}});
      for(const [index,name] of ["Alex Demo","Jordan Demo"].entries())await db.lead.upsert({where:{ownerId_email:{ownerId:state.ownerId,email:`fixture${index+1}@pipelinedesk-evaluation.example.test`}},update:{},create:{ownerId:state.ownerId,email:`fixture${index+1}@pipelinedesk-evaluation.example.test`,contactName:name,companyId:company.id,industry:content.targetIndustries[0],country:content.regions[0],jobTitle:content.jobRoles[0],provider:"synthetic",retrievedAt:new Date(),sourceEvidence:{synthetic:true,purpose:"Saved-lead reuse fixture; not a CSV record"}}});
      result={icpId:icp.id,content:icp.content,modelVersion:icp.modelVersion,promptVersion:icp.promptVersion,syntheticSavedLeads:2,datasetContactsImported:0};
    }else if(stage==="knowledge"){
      const prepared=await createCampaignKnowledgeService(()=>db).prepare(state.ownerId,state.profileId);
      const retrieval=createKnowledgeRetrievalService(()=>db);
      const questions=["What does PipelineDesk do for contact qualification and source-cited follow-ups?","What is the monthly price, and are sales results guaranteed?"];
      if(state.runId){
        const campaign=await db.workflowRun.findFirstOrThrow({where:{id:state.runId,ownerId:state.ownerId,profileId:state.profileId}});
        for(const leadId of validateWorkflowState(campaign.state).leadIds){
          const evaluation=await loadLeadEvaluation(db,state.ownerId,leadId,state.icpId!);
          questions.push(outreachKnowledgeQuestion(evaluation.icpRow.profile.description,evaluation.facts));
        }
        const profile=await db.businessProfile.findFirstOrThrow({where:{id:state.profileId,ownerId:state.ownerId}});
        questions.push(outreachKnowledgeQuestion(profile.description,{},"I'm interested, schedule a call"));
      }
      const checks=[];
      for(const question of questions){
        const found=await retrieval.retrieveKnowledge(state.ownerId,{profileId:state.profileId,question,limit:3});
        const unsupportedQuestion=question.includes("monthly");
        if(!unsupportedQuestion&&(found.status!=="matched"||!found.passages.length))throw new EvaluationDemoError("The supported product question has no usable source. Check the prepared business brief before drafting.");
        if(unsupportedQuestion&&!["matched","no_match"].includes(found.status))throw new EvaluationDemoError("Prepare the product source before checking unsupported-question abstention.");
        checks.push({question,status:found.status,expectedOutcome:unsupportedQuestion?"A source-backed limitation or no-match abstention; never invent pricing or guarantees.":"Retrieve the actual product description with citations.",passages:found.passages.map(passage=>({documentId:passage.documentId,chunkId:passage.chunkId,sourceName:passage.sourceName,version:passage.version,similarity:passage.similarity,startOffset:passage.startOffset,endOffset:passage.endOffset})),unsupportedAnswerGuard:unsupportedQuestion?"Source says pricing and guarantees are not specified; do not invent them.":null});
      }
      result={...prepared,indexedVectors:await db.knowledgeEmbedding.count({where:{chunk:{document:{ownerId:state.ownerId,profileId:state.profileId}}}}),checks,model:"Xenova/all-MiniLM-L6-v2",dimensions:384,providerCalls:0,offline:true};
    }else if(stage==="research"){
      if(retry&&state.runId){
        const previousRun=await db.workflowRun.findFirst({where:{id:state.runId,ownerId:state.ownerId},include:{events:{where:{kind:"tool"},select:{id:true}}}});
        if(previousRun?.status==="failed"){
          const drafts=await db.outreachDraft.count({where:{sourceRunId:previousRun.id,ownerId:state.ownerId}});
          if(previousRun.events.length||drafts)throw new EvaluationDemoError("The earlier failed run contains tool attempts or drafts. Inspect its evidence before any further live request; this command will not replay it.");
          state.previousRunIds=[...(state.previousRunIds??[]),previousRun.id];state.runId=randomUUID();save(state);
        }
      }
      state.runId??=demoId(state.ownerId,"live-evaluation-run-v1");save(state);
      await createWorkflowsService(()=>db).start(state.ownerId,{requestId:state.runId,profileId:state.profileId,icpId:state.icpId,autonomous:true,allowExternalResearch:true,prepareOutreach:true,targetLeadCount:3,includeHunterContact:true});
      const run=await drive(state);
      result={runId:run.id,status:run.status,stage:run.state.stage,selectedLeads:run.state.leadIds.length,fitReviews:run.state.reviewIds.length,usage:run.state.usage};
    }else{
      if(!state.runId)throw new EvaluationDemoError("Run research before engagement.");
      let run=await createWorkflowsService(()=>db).detail(state.ownerId,state.runId);
      if(run.state.stage==="fit_review"){
        for(const id of run.state.reviewIds){
          const review=await db.reviewItem.findFirstOrThrow({where:{id,ownerId:state.ownerId}});
          if(review.status==="pending")await createReviewsService(()=>db).decide(state.ownerId,id,"approved","AUTOMATED EVALUATION-ONLY REVIEW: accept explicitly unknown fit solely to test simulated downstream steps. This is not independent human confirmation or proof of lead fit.");
        }
        await resumeReadyCampaign(()=>db,run.id);run=await drive(state);
      }
      const drafts=createOutreachDraftsService(()=>db);
      if(run.state.stage==="draft_review"){
        for(const id of run.state.draftIds){const draft=await drafts.detail(state.ownerId,id);if(draft.status==="pending_review"&&draft.canApprove)await drafts.review(state.ownerId,id,"approved","AUTOMATED DEMO REVIEW: source-grounding checks passed; simulated contact only. Human relevance and writing-quality review remain pending.");else if(draft.status!=="approved")throw new EvaluationDemoError("A draft is held, failed or stale. Inspect it; do not approve unsupported content.");}
        await resumeReadyCampaign(()=>db,run.id);run=await drive(state);
      }
      if(run.state.stage==="awaiting_reply"){
        const activities=await db.activity.findMany({where:{type:"simulated_contact",lead:{ownerId:state.ownerId},details:{path:["sourceRunId"],equals:run.id}},orderBy:{createdAt:"asc"}});
        const replies=["I'm interested, schedule a call","Not interested, no thanks","Please unsubscribe me"];
        for(const [index,activity] of activities.entries())await createResponsesService(()=>db).submit(state.ownerId,activity.leadId,{requestId:demoId(state.ownerId,`reply:${activity.id}`),activityId:activity.id,text:replies[index]??"Not interested"});
        await resumeReadyCampaign(()=>db,run.id);run=await drive(state);
      }
      if(run.state.stage==="followup_draft_review"){
        for(const id of run.state.draftIds){const draft=await drafts.detail(state.ownerId,id);if(draft.status==="pending_review"&&draft.canApprove)await drafts.review(state.ownerId,id,"approved","AUTOMATED DEMO REVIEW: cited response verified by backend; simulated follow-up only. Independent human quality rating pending.");else if(draft.status!=="approved")throw new EvaluationDemoError("Follow-up needs source review; no unsupported approval was made.");}
        await resumeReadyCampaign(()=>db,run.id);run=await drive(state);
      }
      result={runId:run.id,status:run.status,stage:run.state.stage,usage:run.state.usage,replyOutcomes:run.state.replyOutcomes,approvalPolicy:"Explicitly labelled automated evaluation reviews, not human ratings",realMessagesSent:0};
    }
    record.status="succeeded";record.result=result;record.finishedAt=new Date().toISOString();save(state);return {stage,status:"passed",result};
  }catch(error){record.status="failed";record.error=error instanceof ModelError||error instanceof EvaluationDemoError?error.message:error instanceof Error?error.name:"Unknown error";record.finishedAt=new Date().toISOString();save(state);throw error;}
}
async function summarize(state:State){
  const db=getDatabase();const workflow=state.runId?await createWorkflowsService(()=>db).detail(state.ownerId,state.runId):null;
  const leads=await db.lead.findMany({where:{ownerId:state.ownerId},select:{id:true,provider:true,stage:true}});
  const drafts=await db.outreachDraft.findMany({where:{ownerId:state.ownerId},select:{status:true,grounding:true,responseId:true}});
  const vectors=await db.knowledgeEmbedding.count({where:{chunk:{document:{ownerId:state.ownerId}}}});
  const isolation=(await db.businessProfile.count({where:{id:state.profileId,ownerId:state.otherOwnerId}}))===0;
  const http=await verifyWorkspaceHttp(state);
  const postRunChecks=workflow?.status==="completed"?await verifyCompletedDemo(state):{status:"pending"};
  const summary={recordedAt:new Date().toISOString(),accountEmails:[primaryEmail,secondaryEmail],profileId:state.profileId,runId:state.runId??null,stages:state.attempts,workflowStatus:workflow?.status??null,workflowStage:workflow?.state.stage??null,workflowUsage:workflow?.state.usage??null,modelVersion:state.modelVersion??null,instrumentedModelAttempts:state.modelAttempts,leads:{total:leads.length,synthetic:leads.filter(lead=>lead.provider==="synthetic").length,hunter:leads.filter(lead=>lead.provider==="hunter").length},drafts:{total:drafts.length,supported:drafts.filter(draft=>(draft.grounding as {status?:string}).status==="supported").length,followUps:drafts.filter(draft=>draft.responseId).length},localEmbeddingRows:vectors,ownerIsolation:isolation,http,postRunChecks,simulatedContacts:await db.activity.count({where:{lead:{ownerId:state.ownerId},type:"simulated_contact"}}),opportunities:await db.opportunity.count({where:{ownerId:state.ownerId}}),optOuts:await db.suppression.count({where:{ownerId:state.ownerId}}),hunterCompanyAttempts:await db.discoveryUsage.count({where:{ownerId:state.ownerId}}),hunterContactAttempts:await db.hunterToolUsage.count({where:{ownerId:state.ownerId,kind:"contacts"}}),datasetContactsImported:0,realMessagesSent:0,humanDraftRatings:"pending",browserAcceptance:"pending"};
  writeFileSync(privateDirectory+"live-demo-summary.json",JSON.stringify(summary,null,2)+"\n");return summary;
}
async function verifyCompletedDemo(state:State){
  const db=getDatabase();
  const drafts=await db.outreachDraft.findMany({where:{ownerId:state.ownerId,sourceRunId:state.runId},select:{id:true,status:true,reviewReason:true,grounding:true,lead:{select:{stage:true}}}});
  let claims=0;let citations=0;
  const normalize=(value:string)=>value.trim().replace(/\s+/g," ");
  for(const draft of drafts){
    const grounding=draft.grounding as {status?:string;claims?:{text:string;citations:{chunkId?:string;documentId:string;version:string;startOffset:number;endOffset:number}[]}[]};
    if(draft.status!=="approved"||grounding.status!=="supported"||!grounding.claims?.length)throw new EvaluationDemoError("A completed demo draft lacks a supported saved approval.");
    for(const claim of grounding.claims){
      claims++;if(!claim.citations.length)throw new EvaluationDemoError("A saved product claim has no source citation.");
      for(const citation of claim.citations){
        const chunk=await db.knowledgeChunk.findFirst({where:{...(citation.chunkId?{id:citation.chunkId}:{}),documentId:citation.documentId,startOffset:citation.startOffset,endOffset:citation.endOffset,document:{ownerId:state.ownerId,profileId:state.profileId,version:citation.version}},select:{text:true}});
        if(!chunk||!normalize(chunk.text).includes(normalize(claim.text)))throw new EvaluationDemoError("Saved claim text does not match its owned cited source.");
        citations++;
      }
    }
  }
  const contactsBefore=await db.activity.count({where:{lead:{ownerId:state.ownerId},type:"simulated_contact"}});
  const optOut=drafts.find(draft=>draft.lead.stage==="opted_out");let optOutBlocked:boolean|null=null;
  if(optOut){try{await createSimulatedContactService(()=>db).simulate(state.ownerId,optOut.id);optOutBlocked=false;}catch(error){if(error instanceof OutreachConflictError)optOutBlocked=true;else throw error;}}
  if(optOutBlocked===false)throw new EvaluationDemoError("An opted-out contact was not blocked.");
  const checkpoints=createWorkflowCheckpointer(process.env.DATABASE_URL!);let replayBlocked=false;
  try{replayBlocked=!await createWorkflowExecutor(()=>db,checkpoints).execute(state.runId!);}finally{await checkpoints.end();}
  if(!replayBlocked)throw new EvaluationDemoError("A completed workflow unexpectedly accepted replay.");
  const contactsAfter=await db.activity.count({where:{lead:{ownerId:state.ownerId},type:"simulated_contact"}});
  if(contactsBefore!==contactsAfter)throw new EvaluationDemoError("Verification unexpectedly duplicated a contact activity.");
  return {status:"passed",approvedSourceBackedDrafts:drafts.length,claimsChecked:claims,citationsChecked:citations,allCitationsOwned:true,automatedDemoApprovalCount:drafts.filter(draft=>draft.reviewReason?.startsWith("AUTOMATED")).length,optOutBlocked,completedRunReplayBlocked:replayBlocked,contactActivitiesUnchanged:contactsBefore===contactsAfter,providerCallsDuringPostRunChecks:0};
}
async function verifyWorkspaceHttp(state:State){
  const server=buildApp().listen(0,"127.0.0.1");await new Promise<void>(resolve=>server.once("listening",resolve));
  const base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const primaryLead=await getDatabase().lead.findFirst({where:{ownerId:state.ownerId},select:{id:true}});
  const results:{email:string;login:boolean;expectedUser:boolean;foreignProfileDenied:boolean|null;foreignLeadDenied:boolean|null;leadListOwnerOnly:boolean}[]=[];
  try{
    for(const account of [{email:primaryEmail,password:"SalesGenieDemo!2026Primary",id:state.ownerId},{email:secondaryEmail,password:"SalesGenieDemo!2026Other",id:state.otherOwnerId}]){
      const login=await fetch(base+"/auth/login",{method:"POST",headers:{Origin:"http://127.0.0.1:5173","Content-Type":"application/json"},body:JSON.stringify({email:account.email,password:account.password})});
      const cookie=login.headers.get("set-cookie")?.split(";")[0];
      if(!login.ok||!cookie)throw new EvaluationDemoError("A local demo account could not log in through the real HTTP route.");
      const headers={Cookie:cookie};
      const current=await fetch(base+"/auth/me",{headers});const user=(await current.json()).user;
      const profile=await fetch(base+`/business-profiles/${state.profileId}`,{headers});
      const expectedUser=user?.id===account.id;const foreignProfileDenied=account.id===state.otherOwnerId?profile.status===404:null;
      const list=await fetch(base+"/leads?limit=100",{headers});
      if(!list.ok)throw new EvaluationDemoError("The local demo lead list could not be read.");
      const listed=(await list.json()).leads as {id:string}[];
      const owned=await getDatabase().lead.count({where:{ownerId:account.id,id:{in:listed.map(lead=>lead.id)}}});
      const leadListOwnerOnly=owned===listed.length;
      let foreignLeadDenied:boolean|null=null;
      if(primaryLead&&account.id===state.otherOwnerId)foreignLeadDenied=(await fetch(base+`/leads/${primaryLead.id}`,{headers})).status===404;
      if(!expectedUser||foreignProfileDenied===false||foreignLeadDenied===false||!leadListOwnerOnly||(account.id===state.ownerId&&profile.status!==200))throw new EvaluationDemoError("HTTP owner-isolation verification failed.");
      results.push({email:account.email,login:true,expectedUser,foreignProfileDenied,foreignLeadDenied,leadListOwnerOnly});
      await fetch(base+"/auth/logout",{method:"POST",headers:{...headers,Origin:"http://127.0.0.1:5173"}});
    }
    return {accounts:results,rawTokensPublished:false};
  }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
}
export async function closeEvaluationDemo(){await getKnowledgeEmbeddings().dispose();await getDatabase().$disconnect();}
