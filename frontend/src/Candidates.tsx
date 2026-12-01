import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";

type Factor = { field: string; value: string | null; expected: string[]; status: string; reason: string; points: number; maximum: number };
type Candidate = {
  lead: { id: string; email: string; contactName: string | null; provider: string; company: { name: string | null; domain: string } | null };
  matching: { status: "matched" | "uncertain" | "excluded"; reasons: string[] };
  scoring: { score: number; possibleScore: number; category: string; uncertain: boolean; borderline: boolean; missingEvidence: boolean; factors: Factor[] };
  sources: Record<string, string>; requiresReview: boolean;
};
type Candidates = { icp: { id: string }; candidates: Candidate[]; nextOffset: number | null; pageSummary: { matched: number; uncertain: number; excluded: number }; policy: { version: string; note: string } };
const labels: Record<string, string> = { industry: "Industry", country: "Region", companySize: "Company size", jobTitle: "Role" };

export function CandidatePanel({ icpId }: { icpId: string }) {
  const [data, setData] = useState<Candidates | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    void api<Candidates>(`/icps/${icpId}/candidates?limit=10&offset=${offset}`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [icpId, offset, attempt]);
  return <section className="my-7 rounded-lg border border-line bg-canvas p-5" aria-labelledby="candidates-title">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 id="candidates-title" className="font-medium">Compare saved leads with this ICP</h3><button className="text-sm text-brand underline" onClick={() => setAttempt(value => value + 1)}>Refresh comparison</button></div>
    <p className="mt-3 text-sm leading-6 text-muted">Uses your saved CRM fields only. Missing information stays unknown. This comparison makes no Hunter or LLM calls and does not approve outreach.</p>
    {error ? <p className="mt-4 text-sm text-danger" role="alert">{error}</p> : !data ? <p className="mt-4 text-sm" role="status">Comparing saved leads...</p> : <>
      <p className="my-4 text-xs text-muted">On this page: {data.pageSummary.matched} industry/region matches, {data.pageSummary.uncertain} uncertain, {data.pageSummary.excluded} excluded. Rule version: {data.policy.version}.</p>
      {data.candidates.length === 0 ? <p className="rounded-md border border-line bg-paper p-4 text-sm">No saved leads on this page. Import a reviewed contact from <Link className="text-brand underline" to="/companies">Saved companies</Link>, or add a manual lead.</p> : <ul className="space-y-4">{data.candidates.map(candidate => <li key={candidate.lead.id} className="rounded-md border border-line bg-canvas p-4">
        <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><Link className="break-all font-medium text-brand underline" to={`/leads/${candidate.lead.id}?icpId=${icpId}`}>{candidate.lead.contactName ?? candidate.lead.email}</Link><p className="mt-1 break-all text-xs text-muted">{candidate.lead.email} · Origin: {candidate.lead.provider}</p><p className="mt-1 text-xs text-muted">{candidate.lead.company?.name ?? candidate.lead.company?.domain ?? "Company unknown"}</p></div><span className={`rounded px-2 py-1 text-xs ${candidate.matching.status === "matched" ? "bg-tint text-brand" : "bg-warning-soft text-warning"}`}>{candidate.matching.status === "matched" ? "Industry/region match" : candidate.matching.status === "excluded" ? "Excluded" : "Uncertain match"}</span></div>
        <p className="mt-4 text-sm">Evidence score: <strong>{candidate.scoring.score}/100</strong> · {candidate.scoring.uncertain ? "Provisional " : ""}{candidate.scoring.category}{candidate.scoring.missingEvidence && <span className="text-muted"> · Score ceiling with unresolved evidence: {candidate.scoring.possibleScore}</span>}</p>
        {candidate.matching.status === "excluded" ? <p className="mt-2 text-xs text-warning">A required industry or region does not match. The numeric score does not override this exclusion.</p> : candidate.requiresReview ? <p className="mt-2 text-xs text-warning">Review needed: {candidate.scoring.missingEvidence ? "some evidence is missing or cannot be compared" : "the score is close to a category boundary"}.</p> : null}
        <details className="mt-3"><summary className="cursor-pointer text-sm text-muted">Match evidence and score factors</summary><div className="mt-3 space-y-3">{candidate.scoring.factors.map(factor => <div key={factor.field} className="border-t border-line pt-3 text-xs"><div className="flex justify-between gap-3"><strong>{labels[factor.field] ?? factor.field}</strong><span>{factor.points}/{factor.maximum} · {factor.status}</span></div><p className="mt-1 break-words">Stored: {factor.value ?? "Unknown"} · Target: {factor.expected.join(", ")}</p><p className="mt-1 text-muted">Source: {candidate.sources[factor.field]}. {factor.reason}</p></div>)}</div></details>
      </li>)}</ul>}
      <div className="mt-5 flex items-center gap-4 text-sm"><button className="rounded border border-line px-3 py-2 disabled:opacity-40" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 10))}>Previous</button><span>Page {offset / 10 + 1}</span><button className="rounded border border-line px-3 py-2 disabled:opacity-40" disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
      <details className="mt-4 text-xs text-muted"><summary className="cursor-pointer">How matching works</summary><p className="mt-2 leading-5">{data.policy.note}</p></details>
    </>}
  </section>;
}
