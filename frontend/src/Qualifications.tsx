import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "./api/client";
import { FitReviewDecision } from "./components/FitReviewDecision";

type Factor = { field: string; value: string | null; expected: string[]; points: number; maximum: number; reason: string };
export type Qualification = {
  id: string; leadId: string; score: number; possibleScore: number; category: string; matchStatus: string;
  uncertain: boolean; stale: boolean; createdAt: string; rulesVersion: string;
  gate: { status: string; reason: string };
  snapshot: { scoring: { factors: Factor[] }; sources: Record<string, string> };
  lead: { id: string; email: string; contactName: string | null };
  icp: { id: string; profile: { description: string } };
  reviewItem: { id: string; status: string; reason: string | null; decidedAt: string | null } | null;
};
type List = { qualifications: Qualification[]; nextOffset: number | null; availableIcps: { id: string; profileId: string; description: string }[] };
type Explanation = { status: string; factors: Factor[]; cautions: string[] };
const button = "rounded-md bg-brand px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export function QualificationCard({ value, onSaved }: { value: Qualification; onSaved?: () => void }) {
  return <article className="rounded-md border border-line bg-canvas p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-medium">{value.score}/100 · {value.uncertain ? "Provisional " : ""}{value.category}</h3><p className="mt-1 text-xs text-muted">{value.icp.profile.description.slice(0, 100)} · {new Date(value.createdAt).toLocaleString()} · {value.rulesVersion}</p></div><span className={`rounded px-2 py-1 text-xs ${value.gate.status === "ready" ? "bg-tint text-brand" : "bg-warning-soft text-warning"}`}>{value.stale ? "Stale qualification" : value.gate.status === "pending_review" ? "Pending review" : value.gate.status === "ready" ? "Fit gate clear" : "Blocked"}</span></div>
    <p className="mt-3 text-xs text-muted">{value.gate.reason}</p>
    <p className="mt-2 text-xs text-muted">Required-field match: {value.matchStatus}. Score ceiling with unresolved evidence: {value.possibleScore}.</p>
    {value.reviewItem?.reason && <p className="mt-3 text-xs text-muted">Review: {value.reviewItem.status} · {value.reviewItem.reason}{value.reviewItem.decidedAt ? ` · ${new Date(value.reviewItem.decidedAt).toLocaleString()}` : ""}</p>}
    {onSaved && value.reviewItem?.status === "pending" && <FitReviewDecision review={{id:value.reviewItem.id,qualification:value}} onSaved={onSaved}/>}
    <details className="mt-3 text-xs"><summary className="cursor-pointer text-muted">Saved scoring evidence</summary><ul className="mt-3 space-y-3">{value.snapshot.scoring.factors.map(factor => <li key={factor.field} className="border-t border-line pt-2"><strong>{factor.field}: {factor.points}/{factor.maximum}</strong><p className="mt-1 break-words">Stored: {factor.value ?? "Unknown"} · Target: {factor.expected.join(", ")}</p><p className="mt-1 text-muted">{value.snapshot.sources[factor.field]}. {factor.reason}</p></li>)}</ul></details>
  </article>;
}

export function QualificationPanel({ leadId, changed }: { leadId: string; changed?: () => void }) {
  const [params] = useSearchParams(); const initial = params.get("icpId") ?? "";
  const [data, setData] = useState<List | null>(null);
  const [selected, setSelected] = useState("");
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError(""); setExplanation(null);
    void api<List>(`/leads/${leadId}/qualifications?limit=10&offset=${offset}`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) { setData(value); setSelected(current => value.availableIcps.some(option => option.id === current) ? current : value.availableIcps.some(option => option.id === initial) ? initial : ""); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [leadId, initial, offset, attempt]);
  async function qualify() {
    setBusy(true); setError("");
    try {
      await api(`/leads/${leadId}/qualifications`, "POST", { icpId: selected });
      setOffset(0); setAttempt(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "Qualification failed."); }
    finally { setBusy(false); }
  }
  async function explain() {
    if (!window.confirm("Ask the configured model to prioritize existing match evidence? This makes one model request. It cannot change the rule score or add lead facts.")) return;
    setBusy(true); setError("");
    try { setExplanation((await api<{ explanation: Explanation }>(`/leads/${leadId}/match-explanation`, "POST", { icpId: selected })).explanation); }
    catch (error) { setError(error instanceof Error ? error.message : "Explanation failed."); }
    finally { setBusy(false); }
  }
  return <section className="my-5 rounded-lg border border-line bg-canvas p-6" aria-labelledby="qualification-title">
    <div className="flex flex-wrap justify-between gap-3"><h2 id="qualification-title" className="font-medium">Lead qualification</h2><Link to="/reviews" className="text-sm text-brand underline">Fit review queue</Link></div>
    <p className="mt-2 text-sm leading-6 text-muted">Save a deterministic fit assessment against a business profile's selected ICP. Qualifying does not call Hunter or a model. Missing or borderline evidence needs review; a required-field mismatch stays blocked.</p>
    {error && <p role="alert" className="mt-4 text-sm text-danger">{error} <button className="underline" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Reload</button></p>}
    {!data ? !error && <p role="status" className="mt-4 text-sm">Loading qualifications...</p> : <>
      {!data.availableIcps.length ? <p className="my-4 text-sm">Select an ICP on a <Link className="text-brand underline" to="/business-profiles">business profile</Link> first.</p> : <div className="my-5 flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-sm">Business profile / selected ICP<select value={selected} onChange={event => { setSelected(event.target.value); setExplanation(null); }} disabled={busy} className="mt-2 block w-full rounded-md border border-line bg-canvas p-2"><option value="">Choose a business profile</option>{data.availableIcps.map(option => <option key={option.id} value={option.id}>{option.description}</option>)}</select></label><button className={button} disabled={!selected || busy} onClick={() => void qualify()}>{busy ? "Working..." : "Qualify lead"}</button><button className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50" disabled={!selected || busy} onClick={() => void explain()}>Prioritize evidence with AI</button></div>}
      {explanation && <div className="mb-5 rounded-md border border-line bg-paper p-4 text-sm"><h3 className="font-medium">{explanation.status === "ready" ? "Model-prioritized evidence" : "Model explanation unavailable; rule evidence retained"}</h3><ul className="mt-3 space-y-2">{explanation.factors.map(factor => <li key={factor.field}>{factor.field}: {factor.value ?? "Unknown"}. {factor.reason}</li>)}</ul>{explanation.cautions.map(caution => <p key={caution} className="mt-2 text-xs text-warning">{caution}</p>)}</div>}
      <div className="space-y-3">{data.qualifications.length ? data.qualifications.map(value => <QualificationCard key={value.id} value={value} onSaved={()=>{setAttempt(current=>current+1);changed?.();}} />) : <p className="text-sm text-muted">No saved qualifications on this page.</p>}</div>
      <div className="mt-4 flex items-center gap-4 text-sm"><button className="underline disabled:opacity-40" disabled={offset === 0 || busy} onClick={() => setOffset(Math.max(0, offset - 10))}>Previous</button><span>Page {offset / 10 + 1}</span><button className="underline disabled:opacity-40" disabled={data.nextOffset === null || busy} onClick={() => setOffset(data.nextOffset!)}>Next</button><button className="ml-auto text-brand underline" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Reload saved results</button></div>
    </>}
  </section>;
}
