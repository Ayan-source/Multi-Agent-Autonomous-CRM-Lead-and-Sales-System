// Publish aggregate evidence only, never Hunter contacts or session tokens.
import {readFileSync,writeFileSync} from 'node:fs';
const privateSummary=JSON.parse(readFileSync(new URL('../backend/evaluation/private/live-demo-summary.json',import.meta.url),'utf8'));
const knowledge=privateSummary.stages.knowledge?.result;
const result={recordedAt:privateSummary.recordedAt,status:privateSummary.workflowStatus==='completed'?'completed':'in-progress',workflowStage:privateSummary.workflowStage,
  icpGeneration:privateSummary.stages.icp?.status??'pending',research:privateSummary.stages.research?.status??'pending',knowledge:privateSummary.stages.knowledge?.status??'pending',engagement:privateSummary.stages.engagement?.status??'pending',
  modelVersion:privateSummary.modelVersion,workflowUsage:privateSummary.workflowUsage,instrumentedModelAttempts:privateSummary.instrumentedModelAttempts,
  leads:privateSummary.leads,hunterCompanyAttempts:privateSummary.hunterCompanyAttempts,hunterContactAttempts:privateSummary.hunterContactAttempts,
  localEmbeddingRows:privateSummary.localEmbeddingRows,retrievalChecks:knowledge?.checks.map(check=>({question:check.question,status:check.status,passages:check.passages.length,bestSimilarity:check.passages[0]?.similarity??null,expectedOutcome:check.expectedOutcome}))??[],
  drafts:privateSummary.drafts,ownerIsolation:privateSummary.ownerIsolation,http:privateSummary.http,postRunChecks:privateSummary.postRunChecks??{status:'pending'},simulatedContacts:privateSummary.simulatedContacts,opportunities:privateSummary.opportunities,optOuts:privateSummary.optOuts,
  datasetContactsImported:privateSummary.datasetContactsImported,realMessagesSent:privateSummary.realMessagesSent,
  approvalPolicy:'Automated evaluation-only reviews are explicitly labelled; they are not independent human annotations.',humanDraftRatings:privateSummary.humanDraftRatings,browserAcceptance:privateSummary.browserAcceptance};
writeFileSync(new URL('../docs/evaluation/live-demo-results.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
