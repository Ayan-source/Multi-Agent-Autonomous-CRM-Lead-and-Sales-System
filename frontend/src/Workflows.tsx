import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";
import { CampaignLeads } from "./LeadDiscovery";

type Profile = { id: string; description: string; selectedIcpId: string | null };
type Run = { id: string; profileId: string; status: string; resumeVersion: number; allowExternalResearch: boolean; prepareOutreach: boolean; replyReviewIds: string[]; errorCode: string | null;
  autonomous: boolean; targetLeadCount: number; includeHunterContact: boolean;
  createdAt: string; state: { contactCompanyLimit?: number; stage: string; icpId: string | null; leadIds: string[]; reviewIds: string[]; draftIds: string[]; usage: { steps: number; modelCalls: number; toolCalls: number } };
  events: { id: string; kind: string; createdAt: string; details: Record<string, unknown> }[]; olderEventsOmitted: boolean };
const button = "rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const field = "mt-2 block w-full rounded-md border border-line bg-canvas p-3 text-sm";
const stageNames: Record<string, string> = { followup_draft_review: "Review the response draft", followup_simulate: "Recording the approved follow-up", created: "Waiting to start", icp_review: "Choose an ICP", research: "Researching leads", research_review: "Review found companies or contacts", find_leads: "Loading saved leads", qualify: "Checking lead fit", fit_review: "Review uncertain lead fit", draft_ready: "Ready for an outreach draft", outreach: "Preparing sourced drafts", draft_review: "Review outreach drafts", awaiting_reply: "Add a simulated reply", reply_review: "Resolve reply reviews", response: "Reading saved replies", crm_update: "Updating CRM", completed: "Finished", failed: "Stopped" };
const stageName = (value: string) => stageNames[value] ?? value.replaceAll("_", " ");

function ToolEvidence({value}:{value:unknown}) {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const result=value as Record<string,unknown>;
  const counts=[typeof result.companiesCount==="number"?`${result.companiesCount} companies`:null,typeof result.contactsCount==="number"?`${result.contactsCount} contacts`:null,Array.isArray(result.leadIds)?`${result.leadIds.length} saved leads`:null].filter(Boolean);
  const urls=Array.isArray(result.sourceUrls)?result.sourceUrls.filter((url):url is string=>typeof url==="string"&&/^https?:\/\//.test(url)):[];
  return <>{counts.length>0&&<p className="mt-2 text-xs text-muted">{counts.join(" · ")}{typeof result.source==="string"?` · ${result.source}`:""}</p>}{urls.length>0&&<div className="mt-2 flex flex-wrap gap-3">{urls.map(url=><a key={url} href={url} target="_blank" rel="noreferrer" className="text-xs text-brand underline">{new URL(url).hostname}</a>)}</div>}</>;
}

export function Workflows() {
  const navigate = useNavigate(); const requestId = useRef(crypto.randomUUID());
  const [searchParams]=useSearchParams();
  const activeOnly=searchParams.get("status")==="active";
  const [profiles, setProfiles] = useState<Profile[]>([]); const [profileId, setProfileId] = useState(searchParams.get("profileId")??"");
  const [external, setExternal] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [prepareOutreach, setPrepareOutreach] = useState(false);
  const [contactCompanyLimit,setContactCompanyLimit]=useState(1);
  const [autonomous,setAutonomous]=useState(true);const [targetLeadCount,setTargetLeadCount]=useState(1);
  const [data, setData] = useState<{ runs: Run[]; nextOffset: number | null } | null>(null); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setError("");
    void Promise.all([api<{ profiles: Profile[] }>("/business-profiles?limit=100", "GET", undefined, controller.signal), api<{ runs: Run[]; nextOffset: number | null }>(`/workflows?limit=10&offset=${offset}${activeOnly?"&status=active":""}`, "GET", undefined, controller.signal)])
      .then(([profileData, runs]) => { if (!controller.signal.aborted) { setProfiles(profileData.profiles); setData(runs); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [offset, attempt, activeOnly]);
  async function start(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const profile = profiles.find(item => item.id === profileId);
    try {
      const result = await api<{ run: Run }>("/workflows", "POST", { requestId: requestId.current, profileId, icpId: profile?.selectedIcpId ?? null, allowExternalResearch: external, prepareOutreach,autonomous,targetLeadCount,contactCompanyLimit });
      navigate(`/workflows/${result.run.id}`);
    } catch (error) { setError(error instanceof Error ? error.message : "Starting the workflow failed."); }
    finally { setBusy(false); }
  }
  return <CrmPage title={activeOnly?"Active workflows":"Agent campaigns"}>
    {activeOnly&&<p className="mb-5 text-sm text-muted">Showing queued or running workflows only. <Link to="/workflows" className="text-brand underline">Show all campaigns</Link></p>}
    <p className="mb-6 max-w-2xl text-sm leading-6 text-muted">Choose your business and start a campaign. Agents assess existing leads, research and save new contacts when permitted, qualify them and prepare messages. You review uncertain cases and drafts.</p>
    {!activeOnly&&<form onSubmit={event => void start(event)} className="mb-8 max-w-2xl space-y-4 rounded-lg border border-line bg-canvas p-5">
      <label className="block text-sm font-medium">Business profile<select required disabled={busy} className={field} value={profileId} onChange={event => { setProfileId(event.target.value); requestId.current = crypto.randomUUID(); }}><option value="">Choose a business profile</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.description.slice(0, 100)}</option>)}</select></label>
      <label className="block text-sm font-medium">Maximum company contact lookups<select id="campaign-company-limit" aria-describedby="campaign-company-limit-help" className={field} value={contactCompanyLimit} disabled={busy} onChange={event => { setContactCompanyLimit(Number(event.target.value)); requestId.current=crypto.randomUUID(); }}>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}</option>)}</select><span id="campaign-company-limit-help" className="mt-2 block text-xs text-muted">{!external && <span className="mb-1 block text-warning">Hunter research is off. You can choose a budget now; it applies only when you enable Hunter research below. Changing this value does not start a search.</span>}Free discovery returns up to 100 companies. Each selected domain can return up to 10 contacts; contact credits and application allowances apply. This budget is a maximum, including cached lookups; the agent may finish earlier.</span></label>
      <label className="block text-sm font-medium">Lead goal<select className={field} value={targetLeadCount} disabled={busy} onChange={event=>{setTargetLeadCount(Number(event.target.value));requestId.current=crypto.randomUUID();}}>{[1,2,3].map(count=><option key={count} value={count}>{count} {count===1?'lead':'leads'}</option>)}</select></label>
      <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={autonomous} disabled={busy} className="mt-1" onChange={event=>{setAutonomous(event.target.checked);requestId.current=crypto.randomUUID();}}/><span>Automatic campaign: agents save discovered leads and continue after your saved approvals. Turn off for the existing step-by-step review flow.</span></label>
      {profileId && <p className="text-sm text-muted">{profiles.find(profile => profile.id === profileId)?.selectedIcpId ? "Uses this profile's selected ICP." : "The run will pause until you generate and select an ICP."} <Link className="text-brand underline" to={`/business-profiles/${profileId}`}>View profile and ICP</Link></p>}
      <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={external} disabled={busy} className="mt-1" onChange={event => { setExternal(event.target.checked); requestId.current = crypto.randomUUID(); }} /><span>Enable Hunter research if needed. This lets the model choose company, contact, and verification tools and may use your API allowance.</span></label>
      <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={prepareOutreach} disabled={busy} className="mt-1" onChange={event => { setPrepareOutreach(event.target.checked); requestId.current = crypto.randomUUID(); }} /><span>Prepare sourced outreach drafts after fit checks. This may use Groq; every draft pauses for your approval before simulated contact.</span></label>
      {!external && !prepareOutreach && <p className="text-xs leading-5 text-muted">With both options off, this run checks saved CRM leads without calling Hunter or Groq.</p>}
      {autonomous&&prepareOutreach&&<p className="text-sm leading-6 text-muted">Your business description and notes become a product source. Agents prepare this and your additional product knowledge locally before drafting. Unknown claims still need evidence.</p>}
      <button className={button} disabled={busy || !profileId}>{busy ? "Starting..." : "Start campaign"}</button>
    </form>}
    {error && <p role="alert" className="mb-5 text-sm text-danger">{error}</p>}
    <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-medium">Recent runs</h2><button className="text-sm text-brand underline" onClick={() => setAttempt(value => value + 1)}>Refresh</button></div>
    {!data ? <p role="status">Loading runs...</p> : <><ul className="divide-y divide-line rounded-lg border border-line bg-canvas">{data.runs.map(run => <li key={run.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><Link className="font-medium text-brand underline" to={`/workflows/${run.id}`}>{stageName(run.state.stage)}</Link><p className="mt-1 text-xs text-muted">{new Date(run.createdAt).toLocaleString()}</p></div><span className="rounded-full border border-line px-3 py-1 text-xs">{run.status}</span></li>)}</ul>{data.runs.length === 0 && <p className="py-5 text-sm text-muted">No workflows yet.</p>}<div className="mt-5 flex gap-4 text-sm"><button disabled={offset === 0} className="underline disabled:opacity-40" onClick={() => setOffset(Math.max(0, offset - 10))}>Previous</button><button disabled={data.nextOffset === null} className="underline disabled:opacity-40" onClick={() => setOffset(data.nextOffset!)}>Next</button></div></>}
  </CrmPage>;
}

export function WorkflowDetail() {
  const { runId } = useParams(); const [run, setRun] = useState<Run | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; setError("");
    async function load() {
      try {
        const result = await api<{ run: Run }>(`/workflows/${runId}`, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return; setRun(result.run);
        if (["queued", "running"].includes(result.run.status)||(result.run.autonomous&&result.run.status==="paused")) timer = setTimeout(() => void load(), 2000);
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Loading progress failed."); }
    }
    void load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [runId, attempt]);
  async function resume() {
    if (!run) return; setBusy(true); setError("");
    try {
      const value = await api<{ run: Run }>(`/workflows/${run.id}/resume`, "POST", { expectedVersion: run.resumeVersion, ...(run.state.stage === "fit_review" ? { reviewId: run.state.reviewIds[0] } : ["draft_review","followup_draft_review"].includes(run.state.stage) ? { draftId: run.state.draftIds[0] } : run.state.stage === "reply_review" ? { replyReviewId: run.replyReviewIds[0] } : {}) });
      setRun(value.run); setAttempt(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "Resuming the run failed."); }
    finally { setBusy(false); }
  }
  return <CrmPage title="Campaign progress"><div className="mb-5 flex flex-wrap gap-5 text-sm"><Link className="text-brand underline" to="/workflows">All campaigns</Link><button className="text-brand underline" onClick={() => setAttempt(value => value + 1)}>Refresh progress</button></div>
    {error && <p role="alert" className="mb-5 text-sm text-danger">{error}</p>}
    {!run ? !error && <p role="status">Loading workflow...</p> : <>
      <section className="mb-6 rounded-lg border border-line bg-canvas p-5" aria-live="polite"><p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">{run.status}</p><h2 className="text-xl font-medium">{stageName(run.state.stage)}</h2><p className="mt-3 text-sm text-muted">{run.state.usage.steps} steps · {run.state.usage.modelCalls} model calls · {run.state.usage.toolCalls} tool calls</p>
        <p className="mt-2 text-sm text-muted">{run.autonomous?"Automatic campaign":"Step-by-step workflow"} · {run.state.leadIds.length} selected / {run.targetLeadCount??3} lead goal. Company-lookup ceiling: {run.state.contactCompanyLimit ?? 1}.</p>
        {run.status === "failed" && <p className="mt-4 text-sm text-danger">This run stopped ({run.errorCode ?? "workflow_failed"}). Check provider settings, saved inputs and run history before starting another run. Failed tool requests are not automatically repeated.</p>}
        {run.status === "paused" && <div className="mt-5 border-t border-line pt-4"><p className="mb-3 text-sm leading-6">{run.state.stage === "fit_review" ? "Save decisions for all fit reviews. Automatic campaigns continue after the saved decisions; step-by-step runs use Resume." : run.state.stage === "icp_review" ? "Generate and select an ICP on this business profile, then resume." : ["draft_review","followup_draft_review"].includes(run.state.stage) ? "Review the sourced drafts on each lead. Automatic campaigns continue after saved approvals or rejections. Held drafts can only be rejected." : run.state.stage === "awaiting_reply" ? "Open a contacted lead, reload its simulated reply section, and save a demo reply for this run. Automatic campaigns continue when the reply is saved; step-by-step runs use Resume." : run.state.stage === "reply_review" ? "Resolve the pending reply reviews. Automatic campaigns continue after the saved decisions." : "Open the business profile's search results. Review and save companies, then find and import the contacts you want. Resume to continue research."}</p><div className="flex flex-wrap items-center gap-4"><Link className="text-sm text-brand underline" to={run.state.stage === "fit_review" ? "/reviews" : run.state.stage === "reply_review" ? "/reply-reviews" : `/business-profiles/${run.profileId}`}>{run.state.stage === "fit_review" ? "Open fit reviews" : run.state.stage === "reply_review" ? "Open reply reviews" : "Open business profile"}</Link><Link className="text-sm text-brand underline" to="/companies">Saved companies</Link><button className={button} disabled={busy} onClick={() => void resume()}>{busy ? "Resuming..." : "Resume after review"}</button></div></div>}
        {run.state.stage === "draft_ready" && <p className="mt-4 text-sm text-brand">Lead fit is clear. Outreach draft generation and approval are the next step; this run has sent nothing.</p>}
      </section>
      <CampaignLeads run={run} />
      <h2 className="mb-4 text-lg font-medium">Agent decisions and activity</h2><ol className="space-y-3">{run.events.map(event => <li key={event.id} className="rounded-lg border border-line bg-canvas p-4"><div className="flex flex-wrap justify-between gap-3 text-sm"><span className="font-medium">{typeof event.details.tool === "string" ? event.details.tool : typeof event.details.node === "string" ? event.details.node.replaceAll("_", " ") : event.kind}{typeof event.details.status === "string" ? ` · ${event.details.status}` : ""}</span><time className="text-xs text-muted">{new Date(event.createdAt).toLocaleTimeString()}</time></div><ToolEvidence value={event.details.result}/>{typeof event.details.summary === "string" && <p className="mt-2 text-sm leading-6">{event.details.summary}</p>}{typeof event.details.stage === "string" && <p className="mt-2 text-sm text-muted">{stageName(event.details.stage)}</p>}</li>)}</ol>{run.olderEventsOmitted && <p className="mt-3 text-xs text-muted">Showing the latest 100 events.</p>}
    </>}
  </CrmPage>;
}
