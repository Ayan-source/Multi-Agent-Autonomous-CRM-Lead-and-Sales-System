import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "./Auth";
import { api, ApiError } from "./api/client";

type Lead = { id: string; email: string; contactName: string | null; jobTitle: string | null; provider: string; company: { name: string | null; domain: string } | null };
type SearchRun = { id: string; status: string; errorCode: string | null; state: { stage: string; leadIds: string[]; contactCompanyLimit?: number }; events: { details: Record<string, unknown> }[] };
const button = "rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export function LeadResults({ leads }: { leads: Lead[] }) {
  return <div className="overflow-x-auto rounded-lg border border-line bg-canvas"><table className="w-full text-left text-sm"><thead className="text-muted"><tr>{["Contact", "Company", "Role", "Source"].map(label => <th key={label} className="p-4">{label}</th>)}</tr></thead><tbody>{leads.map(lead => <tr className="border-t border-line" key={lead.id}><td className="p-4"><Link to={`/leads/${lead.id}`} className="font-medium text-brand underline">{lead.contactName ?? lead.email}</Link>{lead.contactName && <p className="mt-1 text-xs text-muted">{lead.email}</p>}</td><td className="p-4">{lead.company?.name ?? lead.company?.domain ?? "Unknown"}</td><td className="p-4">{lead.jobTitle ?? "Unknown"}</td><td className="p-4">{lead.provider}</td></tr>)}</tbody></table></div>;
}

export function CampaignLeads({ run }: { run: SearchRun }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading,setLoading]=useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // Include automatically saved tool results even if qualification later excludes them.
  const ids = [...new Set([...run.state.leadIds, ...run.events.flatMap(event => {
    const result = event.details.result;
    return result && typeof result === "object" && "leadIds" in result && Array.isArray(result.leadIds)
      ? result.leadIds.filter((id): id is string => typeof id === "string") : [];
  })])].filter(id => /^[0-9a-f-]{36}$/i.test(id)).sort();
  const key = ids.join(",");
  useEffect(() => {
    const controller = new AbortController(); setError(""); setLoading(true);
    void Promise.all(ids.map(async id => {
      try{return (await api<{ lead: Lead }>(`/leads/${id}`, "GET", undefined, controller.signal)).lead;}
      catch(error){if(error instanceof ApiError&&error.status===404)return null;throw error;}
    }))
      .then(rows => { if (!controller.signal.aborted) setLeads(rows.filter((row):row is Lead=>row!==null)); })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return () => controller.abort();
  }, [key, attempt]);
  useEffect(()=>{
    const refresh=()=>setAttempt(value=>value+1);
    window.addEventListener("leads-changed",refresh);window.addEventListener("focus",refresh);
    return()=>{window.removeEventListener("leads-changed",refresh);window.removeEventListener("focus",refresh);};
  },[]);
  if (!ids.length) return ["queued","running"].includes(run.status)?null:<p className="my-4 text-sm text-muted">No saved contacts for this run. Check the agent activity for missing evidence, empty results or allowance limits.</p>;
  return <section className="my-5" aria-label="Saved lead results"><h3 className="mb-3 font-medium">Saved lead results</h3>{error ? <p role="alert" className="text-sm text-danger">{error} <button className="underline" onClick={() => setAttempt(value => value + 1)}>Reload leads</button></p> : loading ? <p role="status" className="text-sm text-muted">Loading saved contacts...</p> : leads.length ? <LeadResults leads={leads} /> : <p className="text-sm text-muted">The contacts from this search have been deleted.</p>}<p className="mt-3 text-xs text-muted">Already saved in your Leads section. There is no import step. Fit approval is separate.</p></section>;
}

export function LeadFinder({ profileId, icpId }: { profileId: string; icpId: string }) {
  const { user } = useAuth();
  const storageKey = `salesgenie:lead-finder:${user?.id ?? "anonymous"}:${profileId}:${icpId}`;
  const [runId, setRunId] = useState(() => { try { return typeof sessionStorage === "undefined" ? "" : sessionStorage.getItem(storageKey) ?? ""; } catch { return ""; } });
  const [run, setRun] = useState<SearchRun | null>(null);
  const [starting, setStarting] = useState(false);
  const [contactCompanyLimit, setContactCompanyLimit] = useState(1);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const requestId = useRef(crypto.randomUUID());
  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const result = await api<{ run: SearchRun }>(`/workflows/${runId}`, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        setRun(result.run); setError("");
        if (["queued", "running", "paused"].includes(result.run.status)) timer = setTimeout(() => void load(), 2000);
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load the search."); }
    }
    void load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [runId, attempt]);
  async function find() {
    if (starting) return;
    setStarting(true); setError("");
    try {
      const result = await api<{ run: SearchRun }>("/workflows", "POST", { requestId: requestId.current, profileId, icpId, autonomous: true, contactCompanyLimit, targetLeadCount: 3, includeHunterContact: true, allowExternalResearch: true, prepareOutreach: false });
      setRun(result.run); setRunId(result.run.id); requestId.current = crypto.randomUUID();
      try { sessionStorage.setItem(storageKey, result.run.id); } catch { /* Search still works without browser storage. */ }
      setAttempt(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "Lead search failed."); }
    finally { setStarting(false); }
  }
  const active = starting || (!!runId && !run && !error) || !!run && ["queued", "running"].includes(run.status);
  const summary = run?.events.map(event => event.details.summary).filter((value): value is string => typeof value === "string").at(-1);
  return <section className="my-6 rounded-lg border border-line bg-paper p-5" aria-label="Find leads with your agent">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h3 className="font-medium">Find leads</h3><p className="mt-2 text-sm text-muted">Reuse suitable saved leads, discover companies and save returned contacts automatically. Up to 3 contacts are selected for this run; all imported contacts remain in Leads.</p></div><button className={button} disabled={active} onClick={() => void find()}>{starting || run?.status === "queued" || run?.status === "running" ? "Finding leads..." : "Find leads"}</button></div>
    <label className="mt-4 block text-sm">Maximum company contact lookups for the next search<select className="ml-3 rounded-md border border-line bg-canvas p-2" disabled={active} value={contactCompanyLimit} onChange={event => { setContactCompanyLimit(Number(event.target.value)); requestId.current = crypto.randomUUID(); }}>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
    <p className="mt-3 text-xs leading-5 text-muted">Free discovery: up to 100 companies. The agent prioritizes using available evidence, then requests up to 10 contacts per selected company. At most {contactCompanyLimit} company lookups, subject to separate contact allowances; this is a ceiling, not a promise to use them all. Cached lookups also count toward this run's ceiling. Returned results and Hunter billing may vary. No company operating status is verified by name/domain alone. Opening this page starts no search.</p>
    {error && <p role="alert" className="mt-4 text-sm text-danger">{error} {runId && <button className="underline" onClick={() => setAttempt(value => value + 1)}>Reload search</button>}</p>}
    {run && <><p role="status" className="mt-4 text-sm">{run.status === "failed" ? `Search stopped (${run.errorCode ?? "workflow_failed"}). Saved leads remain available.` : run.state.stage === "fit_review" ? "Leads are saved below. Review uncertain fit before using them for outreach." : run.status === "completed" ? "Search finished. Saved results are listed below." : "The agent is checking saved leads and researching contacts..."}</p><p className="mt-2 text-xs text-muted">Saved company-lookup ceiling for this search: {run.state.contactCompanyLimit ?? 1}.</p>{summary && <p className="mt-2 text-sm text-muted">{summary}</p>}<CampaignLeads run={run} /><div className="mt-4 flex flex-wrap gap-4 text-sm"><Link to="/leads" className="text-brand underline">All saved leads</Link>{run.state.stage === "fit_review" && <Link to="/reviews" className="text-brand underline">Review uncertain fit</Link>}<Link to={`/workflows/${run.id}`} className="text-brand underline">Agent activity</Link></div></>}
  </section>;
}

export function LeadFinderPicker() {
  const [profiles, setProfiles] = useState<{ id: string; description: string; selectedIcpId: string | null }[]>([]);
  const [profileId, setProfileId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ profiles: typeof profiles }>("/business-profiles?limit=100", "GET", undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setProfiles(result.profiles); if (result.profiles.length === 1) setProfileId(result.profiles[0].id); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  const selected = profiles.find(profile => profile.id === profileId);
  return <div className="mb-6">{error ? <p role="alert" className="text-sm text-danger">{error}</p> : loading ? <p role="status" className="text-sm text-muted">Loading your business profiles...</p> : !profiles.length ? <Link className="text-sm text-brand underline" to="/business-profiles/new">Add your business profile to find leads</Link> : <><label className="block max-w-xl text-sm font-medium">Find leads for<select className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" value={profileId} onChange={event => setProfileId(event.target.value)}><option value="">Choose a business profile</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.description.slice(0, 100)}</option>)}</select></label>{selected?.selectedIcpId ? <LeadFinder key={selected.id + selected.selectedIcpId} profileId={selected.id} icpId={selected.selectedIcpId} /> : selected && <p className="mt-3 text-sm text-muted"><Link className="text-brand underline" to={`/business-profiles/${selected.id}`}>Generate and select an ICP</Link> before finding leads.</p>}</>}</div>;
}
