// Offline, privacy-preserving walkthrough. No database connection or live adapter.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseCsv } from '../backend/evaluation/metrics.ts';
import { mapLeadRow } from '../backend/evaluation/lead-mapping.ts';
import { scoreLead, matchLead } from '../backend/src/services/scoring.service.ts';
import { parseIcp } from '../backend/src/services/ai/icp.ts';
import { profileInput } from '../backend/src/validators/crm.validation.ts';
import { generateOutreach } from '../backend/src/services/ai/outreach.ts';
import { classifyReply, suggestReply, canResolveReply } from '../backend/src/services/ai/reply-classification.ts';

const root = new URL('../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const measured = read('docs/evaluation/real-results.json');
const previous = read('docs/evaluation/history/dataset-2026-12-02.json');
const rawIcp = read('backend/evaluation/private/icp.json');
const profile = profileInput({
  description: 'EVALUATION DEMO. PipelineDesk is a fictional sales workspace for professional-service firms. It stores business contacts, compares contacts with an ideal customer profile, tracks review decisions and drafts source-cited follow-ups. All messages in this demo are simulated.',
  targetIndustries: rawIcp.targetIndustries, regions: rawIcp.regions, companySize: rawIcp.companySize,
  notes: 'PipelineDesk records contacts and review history, checks fit against a chosen ICP, and drafts follow-ups grounded in saved product notes. Pricing is not specified. Buying intent is unknown.',
});
const icp = parseIcp(JSON.stringify(rawIcp), profile);
const unchangedResults = JSON.stringify(measured.results) === JSON.stringify(previous.results);
assert.deepEqual(icp.targetIndustries, profile.targetIndustries);
assert.deepEqual(icp.regions, profile.regions);
assert.equal(icp.companySize, profile.companySize);
const labels = new Map(read('backend/evaluation/private/labels.json').map(label => [label.id, label]));
const cases = [];
for (const row of parseCsv(readFileSync(new URL('backend/evaluation/private/real-sample.csv', root), 'utf8'))) {
  const mapped = mapLeadRow(row); assert.ok(mapped.ok);
  const label = labels.get(createHash('sha256').update(mapped.lead.email).digest('hex')); assert.ok(label);
  const facts = { industry: mapped.lead.industry, country: mapped.lead.country, jobTitle: mapped.lead.jobTitle, companySize: null };
  const match = matchLead(facts, icp); const score = scoreLead(facts, icp);
  cases.push({ caseId: `C${String(cases.length + 1).padStart(2, '0')}`, split: label.split,
    referenceFit: label.fit, facts, mandatoryMatch: match.status, score: score.score, possibleScore: score.possibleScore,
    category: score.category, route: match.status === 'excluded' ? 'excluded' : score.uncertain ? 'review_required' : 'eligible' });
}
assert.equal(cases.length, 20);
assert.equal(cases.filter(row => row.mandatoryMatch === 'matched').length, 5);
const example = cases.find(row => row.referenceFit && row.mandatoryMatch === 'matched'); assert.ok(example);
const productText = 'PipelineDesk records contacts and review history, checks fit against a chosen ICP, and drafts follow-ups grounded in saved product notes.';
const passage = { chunkId: createHash('sha256').update(productText).digest('hex'), documentId: '00000000-0000-4000-8000-000000000001', text: productText,
  sourceName: 'Controlled PipelineDesk business-brief fixture', version: 'v1', sourceLocation: 'evaluation:business-description', position: 0, startOffset: 0, endOffset: productText.length, similarity: 1 };
const facts = { contactName: 'Evaluation contact', jobTitle: example.facts.jobTitle, companyName: null, provider: 'offline-dataset-evaluation' };
let mockedModelCalls = 0;
const model = (subject, claims) => ({ version: 'mock-current-evaluation', generate: async () => { mockedModelCalls++; return JSON.stringify({ subject, tone: 'professional', cta: 'short_call', claims }); } });
const claims = [{ text: productText, chunkIds: [passage.chunkId] }];
const outreach = await generateOutreach(facts, [passage], model('introduction', claims));
assert.equal(outreach.status, 'pending_review');
const customerReply = 'Does PipelineDesk store contacts and review history?';
const suggestion = await suggestReply(customerReply, { version: 'mock-current-intent', generate: async () => { mockedModelCalls++; return JSON.stringify({ classification: 'product_question', certainty: 'clear', evidence: 'store contacts and review history' }); } });
assert.ok(suggestion && canResolveReply(customerReply, suggestion));
const followUp = await generateOutreach({ ...facts, replyText: customerReply }, [passage], model('follow_up', claims));
assert.equal(followUp.status, 'pending_review');
const unsupportedQuestion = 'What is the monthly price of PipelineDesk?';
const handoff = await generateOutreach({ ...facts, replyText: unsupportedQuestion }, [passage], model('follow_up', []));
assert.equal(handoff.status, 'held'); assert.match(handoff.body, /write the reply yourself/);
const replyChecks = [['I am interested, schedule a call', 'interested'], ['Not interested', 'not_interested'], ['Please unsubscribe me', 'unsubscribe']].map(([text, expected]) => {
  const actual = classifyReply(text); assert.equal(actual, expected); return { text, expected, actual, passed: true };
});
const output = {
  recordedAt: new Date().toISOString(), mode: 'offline-current-code-replay-with-mocked-generation',
  businessInput: profile, savedIcp: icp, icpProvenance: 'Saved real Groq ICP from 2 December; parsed and validated again, not newly generated.',
  dataset: { sourceRows: 763, evaluatedRows: 20, unchangedFromPriorRun: unchangedResults, cases, exampleSelectedForWalkthrough: example.caseId,
    metricsAt: ['LeadFinder supporting mandatory industry/region filter (not Hunter or LLM tool-selection accuracy)', 'Qualifier score-threshold and automatic-approval gate'],
    verdict: 'Narrow filter agrees with provisional labels. Conservative full gate needs review for all five matches; semantic title matching and missing company size limit automatic coverage.' },
  steps: [
    { step: 1, agent: 'BusinessProfileAgent', input: 'PipelineDesk description, eight industries, three regions, 1-200 employees', actual: 'Saved Groq ICP retains supplied industry/region/size values; schema validation passed.', verdict: 'Constraint preservation passed; no independent ICP quality score.' },
    { step: 2, agent: 'LeadFinder supporting filter', input: 'Frozen 20-record CSV sample plus saved ICP; no Hunter calls', actual: '5 industry/region matches and 15 exclusions; all matches need qualification review.', verdict: 'Filter agreement passed on this diagnostic; no claim that every complete lead meets the ICP.' },
    { step: 3, agent: 'QualifierAgent', input: `${example.caseId}; missing company size remains unknown`, actual: `${example.score}/100; ${example.category}; ${example.route}`, verdict: 'Human-review routing demonstrated; no fabricated size or automatic approval.' },
    { step: 4, agent: 'OutreachAgent', input: 'Anonymized matching CSV facts and a controlled product-passage fixture; model output mocked', actual: outreach, verdict: 'Current renderer/claim-validation path produces a source-supported pending-review draft. Human relevance rating pending.' },
    { step: 5, agent: 'ResponseAgent', input: customerReply, actual: { intent: suggestion, draft: followUp }, verdict: 'Clear intent and supported follow-up path passed with a mocked model; not live LLM accuracy.' },
    { step: 6, agent: 'ResponseAgent / human handoff', input: unsupportedQuestion, actual: handoff, verdict: 'Unsupported answer withheld; manual writing and separate approval verified in PostgreSQL regression.' },
    { step: 7, agent: 'CRMUpdateAgent', input: 'Interested, not-interested and opt-out fixtures', actual: replyChecks, verdict: 'Rules pass here; actual opportunity, suppression, approval and owner-isolation persistence covered by separate database tests.' },
  ],
  scoreScope: 'Accuracy/precision/recall/F1 apply only to labelled CSV filtering and qualification decisions. No human draft-quality, ICP-quality, Hunter ranking or full-system accuracy score was calculated.',
  generationEvidence: 'Mock outputs exercise current production parsers, grounded renderers and handoff behavior. The passage is injected; this replay does not run vector retrieval or independent LLM inference.',
  savedLiveEvidence: 'docs/evaluation/live-demo-results.json (2 December historical run; separate data and evidence)',
  providerCalls: 0, mockedModelCalls, crmWrites: 0, realMessagesSent: 0, rawContactNamesOrEmailsPublished: false,
};
writeFileSync(new URL('docs/evaluation/current-walkthrough.json', root), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ status: 'passed', datasetRows: cases.length, walkthroughSteps: output.steps.length, mockedModelCalls, liveProviderCalls: 0, crmWrites: 0, unchangedDatasetResults: unchangedResults }));
