const dimensions=["relevance","personalization","sourceSupport","tone","callToAction"] as const;
export function summarizeDraftRatings(input:unknown) {
  if(!Array.isArray(input)||!input.length||input.length>1000)throw new Error("Provide 1-1000 independently rated drafts.");
  const seen=new Set<string>();
  for(const row of input) {
    if(!row||typeof row!=="object"||typeof row.id!=="string"||!row.id.trim()||row.id.length>100||seen.has(row.id))throw new Error("Ratings require unique private IDs.");
    seen.add(row.id);
    for(const dimension of dimensions)if(!Number.isInteger(row[dimension])||row[dimension]<1||row[dimension]>5)throw new Error("Each rubric dimension must be rated 1-5 by a human.");
    for(const field of ["durationMs","modelCalls","estimatedCost"])if(typeof row[field]!=="number"||!Number.isFinite(row[field])||row[field]<0)throw new Error("Include measured duration, model calls and estimated cost.");
    if(!Number.isInteger(row.modelCalls)||typeof row.failed!=="boolean"||typeof row.simulated!=="boolean")throw new Error("Include failure and simulation labels.");
  }
  return {ratedDrafts:input.length,dimensionMeans:Object.fromEntries(dimensions.map(dimension=>[dimension,input.reduce((sum,row)=>sum+row[dimension],0)/input.length])),failures:input.filter(row=>row.failed).length,meanDurationMs:input.reduce((sum,row)=>sum+row.durationMs,0)/input.length,modelCalls:input.reduce((sum,row)=>sum+row.modelCalls,0),estimatedCost:input.reduce((sum,row)=>sum+row.estimatedCost,0),simulated:input.filter(row=>row.simulated).length,limitation:"Human-provided observations; this command does not generate or independently verify ratings or cost estimates."};
}
