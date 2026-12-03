import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

// Server rendering checks actual React screens without API calls or browser effects.
globalThis.window = { matchMedia: () => ({ matches: false }) };
globalThis.localStorage = { getItem: () => null };
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { ThemeProvider } = await vite.ssrLoadModule('/src/Theme.tsx');
  const { AuthProvider } = await vite.ssrLoadModule('/src/Auth.tsx');
  const screens = [['Landing','Landing'],['Auth','Login'],['Auth','Register'],['Dashboard','Dashboard'],['Crm','Leads'],['Crm','NewLead'],['Crm','BusinessProfiles'],['Crm','NewProfile'],['Companies','SavedCompanies'],['Reviews','Reviews'],['ReplyReviews','ReplyReviews'],['Outreach','DraftReviews'],['Knowledge','Knowledge'],['Workflows','Workflows']];
  for (const mode of ['light','dark']) for (const [file, name] of screens) {
    globalThis.localStorage.getItem = () => mode;
    const module = await vite.ssrLoadModule(`/src/${file}.tsx`);
    const html = renderToStaticMarkup(h(MemoryRouter, {}, h(ThemeProvider, {}, h(AuthProvider, {}, h(module[name])))));
    assert.ok(html.includes('<main'), `${name}: missing main landmark`);
    assert.ok(html.includes('aria-label="Appearance"'), `${name}: missing theme controls`);
    assert.ok(html.includes(`aria-pressed="true">${mode === 'light' ? 'Light' : 'Dark'}`), `${name}: saved appearance was not restored`);
    assert.ok(!html.includes('undefined'), `${name}: undefined content`);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, `${name}: expected one primary heading`);
    if (name === 'Login' || name === 'Register') {
      assert.ok(html.includes('type="password"'));
      assert.ok(html.includes('<form'));
    }
  }
  const cssFiles = readdirSync(new URL('./dist/assets/', import.meta.url)).filter(file => file.endsWith('.css'));
  const {LeadFinder,LeadResults}=await vite.ssrLoadModule('/src/LeadDiscovery.tsx');
  const finder=renderToStaticMarkup(h(MemoryRouter,{},h(AuthProvider,{},h(LeadFinder,{profileId:'00000000-0000-4000-8000-000000000001',icpId:'00000000-0000-4000-8000-000000000002'}))));
  assert.ok(finder.includes('>Find leads</button>'),'Missing one-action lead discovery');
  assert.ok(finder.includes('Maximum company contact lookups') && finder.includes('up to 10 contacts'),'Missing visible company/contact budget');
  assert.ok(!finder.includes('Save company')&&!finder.includes('Import contact'),'Manual imports exposed as primary action');
  const results=renderToStaticMarkup(h(MemoryRouter,{},h(LeadResults,{leads:[{id:'demo',email:'sam@example.test',contactName:'Sam',jobTitle:'Owner',provider:'hunter',company:{name:'Synthetic company',domain:'example.test'}}]})));
  assert.ok(results.includes('sam@example.test')&&results.includes('Synthetic company')&&results.includes('/leads/demo'),'Saved results must show actual contacts and detail links');
  const {ProductContextProof}=await vite.ssrLoadModule('/src/Outreach.tsx');
  const proof=renderToStaticMarkup(h(MemoryRouter,{},h(ProductContextProof,{grounding:{status:'supported',claims:[{text:'RouteBoard records delivery status.',citations:[{chunkId:'chunk-a'}]}],retrievalEvidence:{profileId:'profile-a',icpId:'icp-a',description:'RouteBoard delivery workspace',question:'Product features',status:'matched',embeddingModel:'synthetic-render-fixture',dimensions:384,passages:[{chunkId:'chunk-a',documentId:'doc-a',sourceName:'Business profile brief',version:'v1',sourceLocation:'Business description and notes',position:0,similarity:.81,text:'RouteBoard records delivery status. <script>alert(1)</script>'}]}}})));
  for(const text of ['Product context used','RouteBoard delivery workspace','RouteBoard records delivery status.','Cited in this draft','Similarity 0.810','Business profile brief','/business-profiles/profile-a']) assert.ok(proof.includes(text),`Missing RAG proof: ${text}`);
  assert.ok(!proof.includes('<script>'),'Retrieved source HTML must be escaped');
  const legacyProof=renderToStaticMarkup(h(MemoryRouter,{},h(ProductContextProof,{grounding:{status:'held'}})));
  assert.ok(legacyProof.includes('no saved retrieval snapshot'),'Older drafts must not fabricate retrieval evidence');
  const {DraftCard,ResponseFollowUp}=await vite.ssrLoadModule('/src/Outreach.tsx');
  const stuckCard=renderToStaticMarkup(h(MemoryRouter,{},h(DraftCard,{draft:{id:'stuck',responseId:'reply-a',status:'generating',subject:'',body:'',generationInterrupted:true,canRetryFollowUp:true,grounding:{status:'pending'}},saved:()=>{}})));
  assert.ok(stuckCard.includes('Draft generation interrupted')&&stuckCard.includes('Retry ResponseAgent follow-up')&&stuckCard.includes('does not restart generation'),'Interrupted work must explain read-only reload and explicit retry');
  const handoffCard=renderToStaticMarkup(h(MemoryRouter,{},h(DraftCard,{draft:{id:'held',responseId:'reply-a',status:'held',subject:'Source review needed',body:'Legacy generic error',canWriteManualReply:true,grounding:{status:'held'}},saved:()=>{}})));
  for(const text of ['Your reply is needed','Write the reply yourself','Save my reply for approval','Why this answer is correct'])assert.ok(handoffCard.includes(text),`Missing human handoff: ${text}`);
  assert.ok(!handoffCard.includes('>Approve draft</button>')&&!handoffCard.includes('Legacy generic error'),'Held handoff cannot be approved as an AI answer');
  const humanCard=renderToStaticMarkup(h(MemoryRouter,{},h(DraftCard,{draft:{id:'human',responseId:'reply-a',status:'pending_review',subject:'Following up',body:'The owner confirmed these details.',grounding:{status:'human_authored'}},saved:()=>{}})));
  assert.ok(humanCard.includes('Human-written follow-up')&&humanCard.includes('Your reply draft is ready')&&humanCard.includes('not verify the human-written message'),'Human authorship must be visible and not misrepresented as grounded AI output');
  const replyPreview=renderToStaticMarkup(h(MemoryRouter,{},h(ResponseFollowUp,{draftId:'reply-draft',saved:()=>{}})));
  assert.ok(replyPreview.includes('aria-expanded="false"')&&!replyPreview.includes('href="#outreach-drafts"'),'A reply should open its specific saved follow-up, not the generic generation form');
  const {QualificationCard}=await vite.ssrLoadModule('/src/Qualifications.tsx');
  const pendingFit={id:'fit-a',score:20,uncertain:true,category:'Low Fit',gate:{status:'pending_review',reason:'Missing evidence'},icp:{profile:{description:'StockPilot'}},createdAt:'2026-12-03T00:00:00Z',rulesVersion:'rules-v2',matchStatus:'uncertain',possibleScore:80,reviewItem:{id:'review-a',status:'pending'},snapshot:{scoring:{factors:[]},sources:{}}};
  const inlineFit=renderToStaticMarkup(h(MemoryRouter,{},h(QualificationCard,{value:pendingFit,onSaved:()=>{}})));
  assert.ok(inlineFit.includes('Approve fit review')&&inlineFit.includes('Reject fit review')&&inlineFit.includes('Decision reason'),'Lead detail must allow fit review in place');
  const readyFit=renderToStaticMarkup(h(MemoryRouter,{},h(QualificationCard,{value:{...pendingFit,gate:{status:'ready',reason:'Clear'},reviewItem:{status:'approved'}},onSaved:()=>{}})));
  assert.ok(!readyFit.includes('Approve fit review'),'An already resolved fit must not offer duplicate approval');
  const {DashboardContent}=await vite.ssrLoadModule('/src/Dashboard.tsx');
  const dashboard=renderToStaticMarkup(h(MemoryRouter,{},h(AuthProvider,{},h(DashboardContent,{data:{leads:12,qualified:2,contacted:1,replied:1,responses:1,opportunities:0,activeWorkflows:0,fitReviews:1,replyReviews:1,draftReviews:1,suppressed:0,generatedAt:'2026-12-03T00:00:00Z',qualificationPolicy:'Current fit'},loading:false,error:'',refresh:()=>{}}))));
  for(const destination of ['/leads?filter=qualified','/leads?filter=contacted','/leads?filter=replied','/leads?filter=opportunities','/workflows?status=active','/draft-reviews','/reviews','/reply-reviews']) assert.ok(dashboard.includes(`href="${destination}"`),`Missing overview destination: ${destination}`);
  const {Leads}=await vite.ssrLoadModule('/src/Crm.tsx');
  const qualifiedPage=renderToStaticMarkup(h(MemoryRouter,{initialEntries:['/leads?filter=qualified']},h(AuthProvider,{},h(Leads))));
  assert.ok(qualifiedPage.includes('Qualified leads')&&qualifiedPage.includes('Show all saved leads'),'Qualified destination must identify its filter');
  const {Workflows}=await vite.ssrLoadModule('/src/Workflows.tsx');
  const activePage=renderToStaticMarkup(h(MemoryRouter,{initialEntries:['/workflows?status=active']},h(AuthProvider,{},h(Workflows))));
  assert.ok(activePage.includes('Active workflows')&&!activePage.includes('>Start campaign</button>'),'Active destination must show the queue, not the creation form');
  const campaignForm=renderToStaticMarkup(h(MemoryRouter,{initialEntries:['/workflows']},h(AuthProvider,{},h(Workflows))));
  const budgetSelect=campaignForm.match(/<select[^>]*id="campaign-company-limit"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(budgetSelect&&!budgetSelect[0].split('>')[0].includes('disabled'),'Company budget must be editable even while Hunter research is off');
  for(const limit of [1,2,3,4,5])assert.ok(budgetSelect[1].includes(`value="${limit}"`),`Missing company budget option ${limit}`);
  assert.ok(campaignForm.includes('Hunter research is off.')&&campaignForm.includes('Changing this value does not start a search.'),'Explain research opt-in independently of budget selection');
  const {CompanySearchPanel}=await vite.ssrLoadModule('/src/Companies.tsx');
  const companyPanel=renderToStaticMarkup(h(MemoryRouter,{},h(CompanySearchPanel,{profileId:'demo'})));
  assert.ok(companyPanel.includes('Save all companies'),'Missing bulk company save');
  const {DeleteLeadButton}=await vite.ssrLoadModule('/src/Crm.tsx');
  const deletion=renderToStaticMarkup(h(MemoryRouter,{},h(DeleteLeadButton,{leadId:'demo',label:'sam@example.test'})));
  assert.ok(deletion.includes('aria-label="Delete lead sam@example.test"')&&deletion.includes('>Delete lead</button>'),'Missing accessible delete action');
  const css = cssFiles.map(file => readFileSync(new URL(`./dist/assets/${file}`, import.meta.url),'utf8')).join('\n');
  for (const marker of ['--sg-bg','--sg-brand','.bg-brand','.text-on-brand','prefers-reduced-motion','/fonts/onest-400.woff2']) assert.ok(css.includes(marker), `Missing compiled style: ${marker}`);
  for (const weight of [400,500]) assert.ok(readFileSync(new URL(`./dist/fonts/onest-${weight}.woff2`,import.meta.url)).length > 10000);
  console.log(JSON.stringify({ screens: screens.length, themes: 2, screenRenders: screens.length * 2, rendering: 'passed', compiledStyles: 'passed', applicationRequests: 0, browserReview: 'pending' }));
} finally { await vite.close(); }
