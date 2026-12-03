import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams, Link, useNavigate, useParams } from "react-router-dom";
import { CrmPage } from "./components/CrmPage";
import { IcpPanel } from "./Icp";
import { VerificationPanel } from "./Verification";
import { QualificationPanel } from "./Qualifications";
import { OutreachPanel } from "./Outreach";
import { ResponsesPanel } from "./Responses";
import { LeadTimeline } from "./Timeline";
import { api, ApiError } from "./api/client";
import { LeadFinderPicker } from "./LeadDiscovery";

type Lead = { id: string; email: string; contactName: string | null; country: string | null; industry: string | null; jobTitle: string | null; provider: string; sourceEvidence: unknown; verificationStatus: string | null; verifiedAt: string | null; company: { name: string | null; domain: string } | null };
type Profile = { id: string; description: string; targetIndustries: string[]; regions: string[]; companySize: string; notes: string | null; createdAt: string };
const button = "inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const input = "mt-2 block w-full rounded-md border border-line bg-canvas p-3 text-sm focus:outline-brand";
function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="rounded-md border border-danger bg-danger-soft p-4 text-sm text-danger">{message} <button className="ml-3 underline" onClick={retry}>Try again</button></div>;
}
export function DeleteLeadButton({leadId,label,deleted}:{leadId:string;label:string;deleted?:()=>void}){
  const navigate=useNavigate();const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  async function remove(){
    if(!window.confirm(`Delete ${label}? Its saved CRM history will also be removed. This cannot be undone.`))return;
    setBusy(true);setError("");
    try{await api<void>(`/leads/${leadId}`,"DELETE");window.dispatchEvent(new Event("leads-changed"));if(deleted)deleted();else navigate("/leads",{replace:true});}
    catch(error){setError(error instanceof Error?error.message:"Could not delete this lead.");}
    finally{setBusy(false);}
  }
  return <span className="inline-flex flex-col items-start gap-2"><button type="button" className="rounded-md border border-danger px-3 py-2 text-sm text-danger disabled:opacity-50" aria-label={`Delete lead ${label}`} disabled={busy} onClick={()=>void remove()}>{busy?"Deleting...":"Delete lead"}</button>{error&&<span role="alert" className="text-xs text-danger">{error}</span>}</span>;
}
export function Leads() {
  const [searchParams]=useSearchParams();
  const filter=searchParams.get("filter")??"all";
  const titles:Record<string,string>={all:"Leads",qualified:"Qualified leads",contacted:"Simulated contacts",replied:"Leads with replies",opportunities:"Open opportunities"};
  const [offset, setOffset] = useState(0);
  useEffect(()=>setOffset(0),[filter]);
  const [data, setData] = useState<{ leads: Lead[]; nextOffset: number | null } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState!=="hidden")setAttempt(value=>value+1);};
    const timer=setInterval(refresh,5000);
    window.addEventListener("focus",refresh);
    return()=>{clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[]);
  useEffect(() => {
    const controller = new AbortController(); setError("");
    void api<{ leads: Lead[]; nextOffset: number | null }>(`/leads?limit=20&offset=${offset}&filter=${encodeURIComponent(filter)}`, "GET", undefined, controller.signal)
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [offset, attempt, filter]);
  return <CrmPage title={titles[filter]??"Leads"}><div className="mb-5 flex flex-wrap items-center justify-between gap-4"><p className="text-sm text-muted">Your saved contacts and their sources.</p><div className="flex items-center gap-4"><Link to="/workflows" className="text-sm text-brand underline">Campaign settings</Link><Link to="/leads/new" className="text-sm text-brand underline">Add manually</Link></div></div>
    {filter!=="all"&&<p className="mb-5 text-sm text-muted">Showing {titles[filter]?.toLowerCase()??filter}. <Link className="text-brand underline" to="/leads">Show all saved leads</Link></p>}
    {filter==="all"&&<LeadFinderPicker />}
    {error ? <LoadError message={error} retry={() => setAttempt(attempt + 1)} /> : !data ? <p role="status">Loading leads...</p> : <>
      {data.leads.length === 0 ? <div className="rounded-lg border border-line bg-canvas p-8"><p>{filter==="all"?"No leads saved yet. Choose your business above and click Find leads. Results appear here automatically.":"No leads match this workspace filter."}</p><Link className="mt-4 inline-block text-brand underline" to="/workflows">Start a campaign</Link></div> : <div className="overflow-x-auto rounded-lg border border-line bg-canvas"><table className="w-full text-left text-sm"><thead className="bg-paper text-muted"><tr>{["Contact", "Company", "Job title", "Source", "Actions"].map(label => <th key={label} className="px-5 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{data.leads.map(lead => <tr key={lead.id} className="border-t border-line"><td className="px-5 py-4"><Link className="font-medium text-brand underline" to={`/leads/${lead.id}`}>{lead.contactName ?? lead.email}</Link><p className="mt-1 text-xs text-muted">{lead.contactName ? lead.email : "Name unknown"}</p></td><td className="px-5 py-4">{lead.company?.name ?? lead.company?.domain ?? "Unknown"}</td><td className="px-5 py-4">{lead.jobTitle ?? "Unknown"}</td><td className="px-5 py-4">{lead.provider}</td><td className="px-5 py-4"><DeleteLeadButton leadId={lead.id} label={lead.email} deleted={()=>{setData(current=>current?{...current,leads:current.leads.filter(row=>row.id!==lead.id)}:current);if(data.leads.length===1&&offset>0)setOffset(Math.max(0,offset-20));else setAttempt(value=>value+1);}}/></td></tr>)}</tbody></table></div>}
      <div className="mt-5 flex items-center gap-4"><button className={button} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</button><span className="text-sm">Page {offset / 20 + 1}</span><button className={button} disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
    </>}
  </CrmPage>;
}
const editable = ["email", "contactName", "jobTitle", "industry", "country"] as const;
const labels = { email: "Email", contactName: "Contact name", jobTitle: "Job title", industry: "Industry", country: "Country" };
function LeadForm({ lead, saved }: { lead?: Lead; saved: (lead: Lead) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    const body = Object.fromEntries(editable.map(key => [key, values.get(key)]));
    setBusy(true); setError(null);
    try { const result = await api<{ lead: Lead }>(lead ? `/leads/${lead.id}` : "/leads", lead ? "PATCH" : "POST", body); saved(result.lead); }
    catch (error) { setError(error instanceof ApiError ? error : new ApiError("Unable to save. Check your connection.")); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="max-w-xl space-y-5 rounded-lg border border-line bg-canvas p-6">
    {editable.map(key => <label key={key} className="block text-sm font-medium">{labels[key]}{key !== "email" && <span className="ml-2 font-normal text-muted">Optional</span>}<input name={key} defaultValue={lead?.[key] ?? ""} type={key === "email" ? "email" : "text"} required={key === "email"} maxLength={key === "email" ? 254 : 200} aria-invalid={!!error?.fields[key]} aria-describedby={error?.fields[key] ? `${key}-error` : undefined} className={input} />{error?.fields[key] && <span id={`${key}-error`} className="mt-1 block text-danger">{error.fields[key]}</span>}</label>)}
    {error && <p role="alert" className="text-sm text-danger">{error.message}</p>}
    <button className={button} disabled={busy}>{busy ? "Saving..." : "Save lead"}</button>
  </form>;
}
export function NewLead() {
  const navigate = useNavigate();
  return <CrmPage title="New lead"><p className="mb-5 text-sm text-muted">Manual entry for development and review. Optional facts can be left blank.</p><LeadForm saved={lead => navigate(`/leads/${lead.id}`)} /></CrmPage>;
}
export function LeadDetail() {
  const [engagementVersion, setEngagementVersion] = useState(0);
  const { leadId } = useParams();
  const [lead, setLead] = useState<Lead | null>(null);
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLead(null); setEdit(false); setError("");
    void api<{ lead: Lead }>(`/leads/${leadId}`, "GET", undefined, controller.signal).then(data => setLead(data.lead)).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [leadId, attempt]);
  return <CrmPage title={lead?.contactName ?? "Lead details"}><Link className="mb-5 inline-block text-sm text-brand underline" to="/leads">Back to leads</Link>
    {error ? <LoadError message={error} retry={() => setAttempt(attempt + 1)} /> : !lead ? <p role="status">Loading lead...</p> : edit ? <><LeadForm lead={lead} saved={value => { setLead(value); setEdit(false); }} /><button className="mt-4 text-sm underline" onClick={() => setEdit(false)}>Cancel</button></> : <>
      <dl className="grid gap-5 rounded-lg border border-line bg-canvas p-6 sm:grid-cols-2">{[...editable.map(key => [labels[key], lead[key] ?? "Unknown"]), ["Company", lead.company?.name ?? lead.company?.domain ?? "Unknown"], ["Provider", lead.provider]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl>
      <VerificationPanel key={`${lead.id}:${lead.email}`} lead={lead} />
      <QualificationPanel key={`qualification:${lead.id}:${lead.email}`} leadId={lead.id} changed={()=>setEngagementVersion(value=>value+1)} />
      <OutreachPanel key={`outreach:${lead.id}:${lead.email}:${engagementVersion}`} leadId={lead.id} />
      <ResponsesPanel key={`responses:${lead.id}:${lead.email}`} leadId={lead.id} changed={() => setEngagementVersion(value => value + 1)} />
      <LeadTimeline key={`timeline:${lead.id}`} leadId={lead.id} refreshKey={engagementVersion} />
      <section className="my-5 rounded-lg border border-line bg-canvas p-6"><h2 className="mb-3 text-sm font-medium">Source evidence</h2><pre className="whitespace-pre-wrap break-words text-xs text-muted">{lead.sourceEvidence ? JSON.stringify(lead.sourceEvidence, null, 2) : "No source evidence recorded."}</pre></section>
      <div className="flex flex-wrap items-center gap-3"><button className={button} onClick={() => setEdit(true)}>Edit lead</button><DeleteLeadButton leadId={lead.id} label={lead.email}/></div>
    </>}
  </CrmPage>;
}
export function NewProfile() {
  const navigate = useNavigate();
  const { profileId } = useParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(!!profileId);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const fields = ["description", "targetIndustries", "regions", "companySize", "notes"] as const;
  const names = { description: "Business description", targetIndustries: "Target industries (comma separated)", regions: "Regions (comma separated)", companySize: "Target company size", notes: "Notes (optional)" };
  function initialValue(field: typeof fields[number]) {
    const value = profile?.[field];
    return Array.isArray(value) ? value.join(", ") : value ?? "";
  }
  useEffect(() => {
    const controller = new AbortController(); setProfile(null); setError(null); setLoadError("");
    if (!profileId) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    void api<{ profile: Profile }>(`/business-profiles/${profileId}`, "GET", undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setProfile(data.profile); setLoading(false); } })
      .catch(error => { if (!controller.signal.aborted) { setLoadError(error.message); setLoading(false); } });
    return () => controller.abort();
  }, [profileId, attempt]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(fields.map(field => [field, String(form.get(field) ?? "")]));
    setBusy(true); setError(null);
    try {
      const result = await api<{ profile: Profile }>(profileId ? `/business-profiles/${profileId}` : "/business-profiles", profileId ? "PATCH" : "POST", { ...values, targetIndustries: values.targetIndustries.split(",").map(s => s.trim()), regions: values.regions.split(",").map(s => s.trim()) });
      navigate(`/business-profiles/${result.profile.id}`);
    } catch (error) { setError(error instanceof ApiError ? error : new ApiError("Unable to save. Check your connection.")); }
    finally { setBusy(false); }
  }
  if (loading) return <CrmPage title="Edit business profile"><p role="status">Loading saved profile...</p></CrmPage>;
  if (loadError) return <CrmPage title="Edit business profile"><LoadError message={loadError} retry={() => setAttempt(attempt + 1)} /></CrmPage>;
  return <CrmPage title={profileId ? "Edit business profile" : "New business profile"}><Link className="mb-5 inline-block text-sm text-brand underline" to="/business-profiles">Back to saved profiles</Link><p className="mb-5 text-sm text-muted">Describe what you sell and which businesses you want to reach.</p>
    {profileId && <p className="mb-5 text-sm text-muted">Saving edits clears the selected ICP. Existing ICP versions remain available for review.</p>}
    <form key={profileId ?? "new"} onSubmit={submit} className="max-w-2xl space-y-5 rounded-lg border border-line bg-canvas p-6">{fields.map(field => <label key={field} className="block text-sm font-medium">{names[field]}<textarea name={field} defaultValue={initialValue(field)} required={field !== "notes"} rows={field === "description" || field === "notes" ? 4 : 2} maxLength={field === "companySize" ? 100 : 5000} className={input} aria-invalid={!!error?.fields[field]} />{error?.fields[field] && <span className="mt-1 block text-sm text-danger">{error.fields[field]}</span>}</label>)}
      {error && <p role="alert" className="text-sm text-danger">{error.message}</p>}<button className={button} disabled={busy}>{busy ? "Saving..." : "Save profile"}</button>
    </form>
  </CrmPage>;
}
function ProfileActions({ profileId, onDeleted }: { profileId: string; onDeleted?: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (!window.confirm("Delete this business profile and all its ICP versions? This cannot be undone.")) return;
    setBusy(true); setError("");
    try {
      await api<void>(`/business-profiles/${profileId}`, "DELETE");
      if (onDeleted) onDeleted(); else navigate("/business-profiles", { replace: true });
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to delete this profile."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4"><div className="flex flex-wrap items-center gap-3">
    <Link to={`/workflows?profileId=${profileId}`} className={button}>Start agent campaign</Link><Link to={`/business-profiles/${profileId}/edit`} className="rounded-md border border-line px-4 py-2 text-sm text-brand">Edit</Link>
    <button disabled={busy} onClick={() => void remove()} className="rounded-md border border-danger px-4 py-2 text-sm text-danger disabled:opacity-50">{busy ? "Deleting..." : "Delete"}</button>
  </div>{error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}</div>;
}
export function BusinessProfiles() {
  const [data, setData] = useState<{ profiles: Profile[]; nextOffset: number | null } | null>(null);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    void api<{ profiles: Profile[]; nextOffset: number | null }>(`/business-profiles?limit=20&offset=${offset}`, "GET", undefined, controller.signal)
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [offset, attempt]);
  return <CrmPage title="Business profiles">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><p className="text-sm text-muted">Revisit a saved profile or create one for a new business.</p><Link to="/business-profiles/new" className={button}>New profile</Link></div>
    {error ? <LoadError message={error} retry={() => setAttempt(attempt + 1)} /> : !data ? <p role="status">Loading saved profiles...</p> : <>
      {data.profiles.length === 0 ? <p className="rounded-lg border border-line bg-canvas p-6 text-sm">No profiles saved yet. Choose New profile to get started.</p> : <ul className="space-y-4">{data.profiles.map(profile => <li key={profile.id} className="rounded-lg border border-line bg-canvas p-6">
        <h2><Link className="font-medium text-brand underline" to={`/business-profiles/${profile.id}`}>{profile.description.length > 160 ? profile.description.slice(0, 160) + "..." : profile.description}</Link></h2>
        <p className="mt-3 text-sm text-muted">{profile.targetIndustries.join(", ")} · {profile.regions.join(", ")} · {profile.companySize}</p>
        <p className="mt-3 text-xs text-muted">Saved {new Date(profile.createdAt).toLocaleString()}</p>
        <Link className={`${button} mt-4`} to={`/business-profiles/${profile.id}`}>Open profile &amp; ICP</Link>
        <ProfileActions profileId={profile.id} onDeleted={() => { if (data.profiles.length === 1 && offset > 0) setOffset(offset - 20); else setAttempt(attempt + 1); }} />
      </li>)}</ul>}
      <div className="mt-5 flex items-center gap-4"><button className={button} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</button><span className="text-sm">Page {offset / 20 + 1}</span><button className={button} disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
    </>}
  </CrmPage>;
}
export function SavedProfile() {
  const { profileId } = useParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setProfile(null); setError("");
    void api<{ profile: Profile }>(`/business-profiles/${profileId}`, "GET", undefined, controller.signal).then(data => setProfile(data.profile)).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [profileId, attempt]);
  return <CrmPage title="Saved business profile"><Link className="mb-5 inline-block text-sm text-brand underline" to="/business-profiles">Back to saved profiles</Link>{profile && <ProfileActions profileId={profile.id} />}{profile && <IcpPanel key={profile.id} profileId={profile.id} />}{error ? <LoadError message={error} retry={() => setAttempt(attempt + 1)} /> : !profile ? <p role="status">Loading profile...</p> : <dl className="space-y-6 rounded-lg border border-line bg-canvas p-6">{[["Description", profile.description], ["Target industries", profile.targetIndustries.join(", ")], ["Regions", profile.regions.join(", ")], ["Company size", profile.companySize], ["Notes", profile.notes ?? "No notes"]].map(([key, value]) => <div key={key}><dt className="mb-2 text-xs text-muted">{key}</dt><dd className="whitespace-pre-wrap break-words text-sm">{value}</dd></div>)}</dl>}</CrmPage>;
}
