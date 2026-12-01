import { createHash } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { knowledgeDemo } from "../fixtures/knowledge-demo.ts";
import { CHUNK_VERSION, knowledgeChunks } from "./knowledge-chunks.service.ts";

export function demoId(ownerId:string, kind:string) {
  const hex=createHash("sha256").update(`salesgenie-demo-v1:${ownerId}:${kind}`).digest("hex");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
}
export const demoProfile={description:"SYNTHETIC DEMO ONLY. StockPilot is a fictional inventory application for independent retail shops. It tracks quantities, supports reorder reminders and CSV inventory exports.",targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50",notes:"Author-written demo fixtures. No real contacts, pricing or customer results."};
export const demoIcp={targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50",jobRoles:["Owner"],rationale:"Fictional shop owners using the supplied inventory capabilities.",unknowns:["Buying intent is unknown.","No pricing or customer outcomes supplied."]};
export const demoLeads=[
  {email:"sam@northstar-demo.example.test",contactName:"Sam Ali (demo)",industry:"Retail",country:"Pakistan",jobTitle:"Owner"},
  {email:"amina@fieldwork-demo.example.test",contactName:"Amina Khan (demo)",industry:null,country:"Pakistan",jobTitle:null},
  {email:"daniel@forma-demo.example.test",contactName:"Daniel Reed (demo)",industry:"Design",country:"United Kingdom",jobTitle:"Designer"},
];
export async function seedDemo(database:PrismaClient,ownerId:string) {
  return database.$transaction(async tx=>{
    await tx.user.findUniqueOrThrow({where:{id:ownerId},select:{id:true}});
    const profileId=demoId(ownerId,"profile");const icpId=demoId(ownerId,"icp");
    const existing=await tx.businessProfile.findUnique({where:{id:profileId}});
    if(existing&&existing.ownerId!==ownerId)throw new Error("Demo identity conflict.");
    await tx.businessProfile.upsert({where:{id:profileId},update:{},create:{id:profileId,ownerId,...demoProfile,selectedIcpId:icpId}});
    await tx.icp.upsert({where:{id:icpId},update:{},create:{id:icpId,profileId,content:demoIcp,promptVersion:"demo-v1",modelVersion:"author-written-no-model"}});
    const companyId=demoId("shared","company");
    const company=await tx.company.upsert({where:{domain:"northstar-demo.example.test"},update:{},create:{id:companyId,domain:"northstar-demo.example.test",name:"Northstar Retail (demo)",industry:"Retail",country:"Pakistan",headcount:"11-50",provider:"synthetic",sourceEvidence:{synthetic:true}}});
    if(company.provider!=="synthetic"||company.id!==companyId)throw new Error("Demo company conflicts with existing data.");
    const leadIds:string[]=[];
    for(const [index,input] of demoLeads.entries()) {
      const id=demoId(ownerId,`lead:${index}`);leadIds.push(id);
      const current=await tx.lead.findUnique({where:{ownerId_email:{ownerId,email:input.email}}});
      if(current&&current.id!==id)throw new Error("A demo email is already used by another record.");
      await tx.lead.upsert({where:{id},update:{},create:{id,ownerId,...input,companyId:index===0?company.id:null,provider:"synthetic",sourceKey:`demo-v1:${index}`,sourceEvidence:{synthetic:true,source:"author-written demo"}}});
    }
    for(const [index,input] of knowledgeDemo.entries()) {
      const id=demoId(ownerId,`knowledge:${index}`);
      await tx.knowledgeDocument.upsert({where:{id},update:{},create:{id,ownerId,profileId,...input,contentHash:createHash("sha256").update(JSON.stringify(input)).digest("hex"),chunkVersion:CHUNK_VERSION,chunks:{create:knowledgeChunks(id,input.text)}}});
    }
    return {profileId,icpId,leadIds,knowledgeDocuments:knowledgeDemo.length,synthetic:true,providerCalls:0};
  },{timeout:15000});
}
