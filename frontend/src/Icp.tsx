import { useEffect, useState } from "react";
import { api } from "./api/client";
import { CompanySearchPanel } from "./Companies";
import { CandidatePanel } from "./Candidates";
import { LeadFinder } from "./LeadDiscovery";
type Content = { targetIndustries: string[]; regions: string[]; companySize: string; jobRoles: string[]; rationale: string; unknowns: string[] };
type Icp = { id: string; content: Content; createdAt: string; promptVersion: string; modelVersion: string };
type Versions = { icps: Icp[]; selectedIcpId: string | null };
export function IcpPanel({ profileId }: { profileId: string }) {
  const [data, setData] = useState<Versions | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [manualOpen,setManualOpen]=useState(false);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    void api<Versions>(`/business-profiles/${profileId}/icps`, "GET", undefined, controller.signal).then(setData)
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [profileId, attempt]);
  async function generate() {
    setBusy(true); setError("");
    try {
      await api(`/business-profiles/${profileId}/icps`, "POST", {});
      setData(await api<Versions>(`/business-profiles/${profileId}/icps`));
    } catch (error) { setError(error instanceof Error ? error.message : "Could not generate ICP."); }
    finally { setBusy(false); }
  }
  async function select(icpId: string) {
    setBusy(true); setError("");
    try {
      await api(`/business-profiles/${profileId}/selected-icp`, "PATCH", { icpId });
      setData(current => current ? { ...current, selectedIcpId: icpId } : current);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not select ICP."); }
    finally { setBusy(false); }
  }
  return <section className="mt-8 border-t border-line pt-7" aria-labelledby="icp-title">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4"><h2 id="icp-title" className="text-xl font-medium">Ideal customer profiles</h2><button disabled={busy || !data} onClick={() => void generate()} className="rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50">{busy ? "Working..." : "Generate ICP"}</button></div>
    <p className="mb-5 text-sm text-muted">Review proposed targets and unknowns, then select a version for matching.</p>
    {error && <div role="alert" className="mb-4 rounded border border-danger bg-danger-soft p-4 text-sm text-danger">{error} <button onClick={() => setAttempt(attempt + 1)} className="ml-2 underline">Reload</button></div>}
    {!data && !error && <p role="status">Loading ICP versions...</p>}
    {data?.icps.length === 0 && <p className="text-sm text-muted">No generated versions yet.</p>}
    {data?.selectedIcpId && <LeadFinder key={profileId + data.selectedIcpId} profileId={profileId} icpId={data.selectedIcpId} />}
    {data?.selectedIcpId && <details className="my-5 text-sm" onToggle={event=>setManualOpen(event.currentTarget.open)}><summary className="cursor-pointer text-muted">Optional manual research and saved-lead comparison</summary>{manualOpen&&<><CompanySearchPanel key={profileId + data.selectedIcpId} profileId={profileId} /><CandidatePanel key={data.selectedIcpId} icpId={data.selectedIcpId} /></>}</details>}
    <div className="space-y-4">{data?.icps.map((icp, index) => <article key={icp.id} className="rounded-lg border border-line bg-canvas p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="font-medium">Version {data.icps.length - index} {data.selectedIcpId === icp.id && <span className="ml-2 text-sm text-brand">Selected</span>}</h3><button className="rounded border border-line px-3 py-2 text-sm disabled:opacity-50" disabled={busy || data.selectedIcpId === icp.id} onClick={() => void select(icp.id)}>Select version</button></div>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">{[["Industries", icp.content.targetIndustries.join(", ")], ["Regions", icp.content.regions.join(", ")], ["Company size", icp.content.companySize], ["Suggested roles", icp.content.jobRoles.join(", ")], ["Rationale", icp.content.rationale], ["Unknowns", icp.content.unknowns.join("; ")]].map(([label, value]) => <div key={label}><dt className="mb-1 text-xs text-muted">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>)}</dl>
      <p className="mt-5 text-xs text-muted">{new Date(icp.createdAt).toLocaleString()} · {icp.modelVersion} · {icp.promptVersion}</p>
    </article>)}</div>
  </section>;
}
