// Run with node --experimental-strip-types from the repository root.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { runEvaluation } from '../backend/evaluation/evaluate-leads.ts';
const directory=new URL('../backend/evaluation/private/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('sample-manifest.json',directory),'utf8'));
const result=runEvaluation(['--csv','backend/evaluation/private/real-sample.csv','--labels','backend/evaluation/private/labels.json','--icp','backend/evaluation/private/icp.json','--permission','confirmed']);
const icp=JSON.parse(readFileSync(new URL('icp.json',directory),'utf8'));
const output={recordedAt:new Date().toISOString(),manifest,icp:{targetIndustries:icp.targetIndustries,regions:icp.regions,companySize:icp.companySize,jobRoles:icp.jobRoles},...result,
  annotationStatus:'Assistant-authored provisional reference labels; independent human confirmation pending.',
  interpretation:{mandatoryFilter:'Industry/region retrieval only; not complete qualification or buying-intent prediction.',automaticGate:'False includes withheld approval. Routing distinguishes review abstention from explicit exclusion.',populationClaim:'No population accuracy or independent blinded-test claim; 20 purposively selected records.'}};
mkdirSync(new URL('../docs/evaluation/',import.meta.url),{recursive:true});
writeFileSync(new URL('../docs/evaluation/real-results.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({status:'recorded',sampleRecords:manifest.sampleRows,annotationStatus:output.annotationStatus,results:result.results,crmWrites:0,providerCalls:0},null,2));
