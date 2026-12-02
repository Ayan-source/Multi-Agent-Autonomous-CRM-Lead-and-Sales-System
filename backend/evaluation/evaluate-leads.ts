import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { mapLeadRow } from "./lead-mapping.ts";
import { classificationMetrics, parseCsv } from "./metrics.ts";
import { scoreLead, matchLead, type LeadFacts } from "../src/services/scoring.service.ts";
import { parseIcp, type IcpContent } from "../src/services/ai/icp.ts";
import { profileInput } from "../src/validators/crm.validation.ts";

const demoIcp: IcpContent={targetIndustries:["Retail"],regions:["Pakistan"],companySize:"1-50",jobRoles:["Owner"],rationale:"Synthetic offline test",unknowns:["Buying intent unknown"]};
type Sample={id:string;split:"development"|"held-out";actual:boolean;facts:LeadFacts};
export function evaluateFit(samples: Sample[], icp: IcpContent, fullPredictions?: Record<string, boolean>) {
  if(!samples.length || new Set(samples.map(row=>row.id)).size!==samples.length)throw new Error("Samples must have unique IDs and cannot be empty.");
  const decisions=samples.map(sample=>{
    if(!["development","held-out"].includes(sample.split)||typeof sample.actual!=="boolean")throw new Error("Invalid evaluation label.");
    const score=scoreLead(sample.facts,icp); const matched=matchLead(sample.facts,icp);
    return {...sample,ruleOnly:score.score>=75,autoGate:score.score>=75&&!score.uncertain&&matched.status==="matched",mandatoryMatch:matched.status==="matched",excluded:matched.status==="excluded",reviewRequired:matched.status!=="excluded"&&score.uncertain};
  });
  if(fullPredictions && (Object.keys(fullPredictions).length!==samples.length || samples.some(sample=>typeof fullPredictions[sample.id]!=="boolean")))throw new Error("Full-flow predictions must cover exactly the labeled sample IDs.");
  return Object.fromEntries((["development","held-out"] as const).map(split=>{
    const selected=decisions.filter(row=>row.split===split);
    const excluded=selected.filter(row=>row.excluded).length;const reviewRequired=selected.filter(row=>row.reviewRequired).length;const autoApproved=selected.filter(row=>row.autoGate).length;
    return [split,{mandatoryIndustryRegionFilter:classificationMetrics(selected.map(row=>({actual:row.actual,predicted:row.mandatoryMatch}))),ruleOnly:classificationMetrics(selected.map(row=>({actual:row.actual,predicted:row.ruleOnly}))),automaticGate:classificationMetrics(selected.map(row=>({actual:row.actual,predicted:row.autoGate}))),routing:{excluded,reviewRequired,autoApproved,notQualified:selected.length-excluded-reviewRequired-autoApproved,missingCompanySize:selected.filter(row=>!row.facts.companySize).length},recordedFullFlow:fullPredictions?classificationMetrics(selected.map(row=>({actual:row.actual,predicted:fullPredictions[row.id]}))):null}];
  }));
}
function readBounded(file:string) { if(statSync(file).size>10_000_000)throw new Error("Input exceeds 10 MB.");return readFileSync(file,"utf8"); }
export function runEvaluation(args:string[]) {
  const start=performance.now();
  const values:Record<string,string>={};
  for(let i=0;i<args.length;i+=2) {if(!["--csv","--labels","--icp","--predictions","--permission"].includes(args[i])||!args[i+1]||values[args[i]])throw new Error("Use --csv PATH --labels PATH --icp PATH --permission confirmed, optionally --predictions PATH.");values[args[i]]=args[i+1];}
  let icp=demoIcp; let samples:Sample[]=[];let rejected=0;
  if(Object.keys(values).length) {
    if(!values["--csv"]||!values["--labels"]||!values["--icp"]||values["--permission"]!=="confirmed")throw new Error("Confirm permitted offline use and supply CSV, independent labels, and ICP files.");
    const raw=JSON.parse(readBounded(values["--icp"]));
    icp=parseIcp(JSON.stringify(raw),profileInput({description:"Offline evaluation ICP",targetIndustries:raw.targetIndustries,regions:raw.regions,companySize:raw.companySize}));
    const labels=JSON.parse(readBounded(values["--labels"]));
    if(!Array.isArray(labels))throw new Error("Labels must be an array of {id,split,fit}.");
    const byId=new Map(labels.map(label=>{if(!/^[a-f0-9]{64}$/.test(label.id)||typeof label.fit!=="boolean"||!["development","held-out"].includes(label.split))throw new Error("Invalid independent label.");return [label.id,label];}));
    if(byId.size!==labels.length)throw new Error("Duplicate labels.");
    const seen=new Set<string>();
    for(const row of parseCsv(readBounded(values["--csv"]))) {
      const mapped=mapLeadRow(row);if(!mapped.ok){rejected++;continue;}
      const id=createHash("sha256").update(mapped.lead.email).digest("hex");
      if(seen.has(id))throw new Error("Duplicate contact: prevent split leakage before evaluation.");seen.add(id);
      const label=byId.get(id);if(!label)continue;
      samples.push({id,split:label.split,actual:label.fit,facts:{industry:mapped.lead.industry,country:mapped.lead.country,jobTitle:mapped.lead.jobTitle,companySize:null}});
    }
    if(samples.length!==labels.length)throw new Error("Every label must reference one valid CSV contact.");
  } else {
    samples=Array.from({length:12},(_,index)=>({id:`synthetic-${index}`,split:index<6?"development":"held-out",actual:index%3===0,facts:index%3===0?{industry:"Retail",country:"Pakistan",companySize:"11-50",jobTitle:"Owner"}:index%3===1?{industry:"Design",country:"France",companySize:"11-50",jobTitle:"Designer"}:{industry:null,country:"Pakistan",jobTitle:"Owner"}}));
  }
  if(!samples.some(row=>row.split==="development")||!samples.some(row=>row.split==="held-out"))throw new Error("Keep both development and held-out labeled sets.");
  const predictions=values["--predictions"]?JSON.parse(readBounded(values["--predictions"])):undefined;
  if(values["--predictions"]&&(!predictions||typeof predictions!=="object"||Array.isArray(predictions)))throw new Error("Recorded predictions must be an ID-to-boolean object.");
  return {dataset:values["--csv"]?"reserved-csv-permitted-offline":"synthetic-harness-only",results:evaluateFit(samples,icp,predictions),rejectedRows:rejected,durationMs:Math.round(performance.now()-start),modelCalls:0,providerCalls:0,estimatedProviderCost:0,crmWrites:0,limitations:["Synthetic results validate the harness, not real-world lead quality.","CSV company size is unknown; missing evidence is never invented.","Rule-only and automatic-gate metrics are an ablation, not an LLM evaluation.","Full-flow comparison requires separately recorded decisions on the same labeled IDs.","Hashed IDs are pseudonymous; keep input and label files private."]};
}
