import assert from "node:assert/strict";
import { test } from "node:test";
import { classificationMetrics, parseCsv } from "../evaluation/metrics.ts";
import { runEvaluation, evaluateFit } from "../evaluation/evaluate-leads.ts";
import { summarizeDraftRatings } from "../evaluation/draft-rubric.ts";
test("evaluation counts confusion cases and leaves undefined ratios null",()=>{
  assert.deepEqual(classificationMetrics([{actual:true,predicted:true},{actual:true,predicted:false},{actual:false,predicted:true},{actual:false,predicted:false}]),{samples:4,truePositive:1,trueNegative:1,falsePositive:1,falseNegative:1,precision:.5,recall:.5,f1:.5,accuracy:.5});
  assert.equal(classificationMetrics([]).accuracy,null);assert.equal(classificationMetrics([{actual:false,predicted:false}]).recall,null);
});
test("CSV preserves quoted commas, escaped quotes and lines while rejecting malformed records",()=>{
  assert.deepEqual(parseCsv('a,b\r\n"hello, there","a""b"\r\n"two\nlines",ok'),[{a:"hello, there",b:'a"b'},{a:"two\nlines",b:"ok"}]);
  for(const csv of ['a,a\n1,2','a,b\n1','a,b\n"oops,2','a,b\n"ok"bad,2'])assert.throws(()=>parseCsv(csv));
});
test("default evaluation is synthetic, isolated and reports both splits honestly",()=>{
  const result=runEvaluation([]);assert.equal(result.dataset,"synthetic-harness-only");assert.equal(result.crmWrites,0);assert.equal(result.modelCalls,0);
  assert.equal(result.results["held-out"].ruleOnly.samples,6);assert.equal(result.results["held-out"].recordedFullFlow,null);
  assert.throws(()=>runEvaluation(["--csv","private.csv"]));
});

test("real-data diagnostics distinguish review abstention from explicit rejection",()=>{
  const icp={targetIndustries:["Retail"],regions:["Canada"],companySize:"1-200",jobRoles:["Owner"],rationale:"Frozen target",unknowns:["Company size"]};
  const result=evaluateFit([{id:"positive",split:"held-out",actual:true,facts:{industry:"Retail",country:"Canada",jobTitle:"Owner",companySize:null}},{id:"negative",split:"held-out",actual:false,facts:{industry:"Design",country:"Canada",jobTitle:"Owner",companySize:null}}],icp)["held-out"];
  assert.deepEqual(result.routing,{excluded:1,reviewRequired:1,autoApproved:0,notQualified:0,missingCompanySize:2});
  assert.equal(result.mandatoryIndustryRegionFilter.recall,1);
  assert.equal(result.automaticGate.recall,0);assert.equal(result.automaticGate.precision,null);
});
test("human rubric aggregates measured observations and rejects missing or fabricated-scale values",()=>{
  const rating={id:"private-1",relevance:4,personalization:3,sourceSupport:5,tone:4,callToAction:3,durationMs:900,modelCalls:1,estimatedCost:0,failed:false,simulated:true};
  const result=summarizeDraftRatings([rating]);assert.equal(result.dimensionMeans.sourceSupport,5);assert.equal(result.modelCalls,1);assert.equal(result.simulated,1);
  assert.throws(()=>summarizeDraftRatings([{...rating,sourceSupport:6}]));assert.throws(()=>summarizeDraftRatings([rating,rating]));assert.throws(()=>summarizeDraftRatings([]));
});
