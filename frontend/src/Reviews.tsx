import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";
import { QualificationCard, type Qualification } from "./Qualifications";

type Review = { id: string; status: string; reason: string | null; qualification: Qualification };
function ReviewDecision({ review, onSaved }: { review: Review; onSaved: () => void }) {
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function save(decision: "approved" | "rejected") {
    setBusy(true); setError("");
    try { await api(`/review-items/${review.id}`, "PATCH", { decision, reason }); onSaved(); }
    catch (error) { setError(error instanceof Error ? error.message : "Decision failed. Reload the queue."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4"><label className="block text-sm">Decision reason<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={2} disabled={busy} className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" /></label><div className="mt-3 flex flex-wrap gap-3"><button className="rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50" disabled={busy || !reason.trim() || review.qualification.stale} onClick={() => void save("approved")}>Approve fit review</button><button className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50" disabled={busy || !reason.trim()} onClick={() => void save("rejected")}>Reject fit review</button></div>{review.qualification.stale && <p className="mt-3 text-xs text-warning">Inputs changed. Requalify the lead before approval; this old item can still be rejected.</p>}{error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}</div>;
}

export function Reviews() {
  const [status, setStatus] = useState("pending"); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<{ reviews: Review[]; nextOffset: number | null } | null>(null); const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    void api<{ reviews: Review[]; nextOffset: number | null }>(`/review-items?status=${status}&limit=10&offset=${offset}`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData(value); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [status, offset, attempt]);
  return <CrmPage title="Fit review queue"><p className="mb-5 text-sm leading-6 text-muted">Resolve uncertain or borderline lead qualifications with a saved reason. Decisions clear or block the fit gate only; they do not approve or send outreach. Changed inputs require a new qualification.</p>
    <div className="mb-5 flex flex-wrap justify-between gap-3"><label className="text-sm">Show<select className="ml-3 rounded-md border border-line bg-canvas p-2" value={status} onChange={event => { setStatus(event.target.value); setOffset(0); }}>{["pending", "approved", "rejected", "all"].map(value => <option key={value}>{value}</option>)}</select></label><button className="text-sm text-brand underline" onClick={() => setAttempt(value => value + 1)}>Reload queue</button></div>
    {error ? <p role="alert" className="text-sm text-danger">{error}</p> : !data ? <p role="status">Loading fit reviews...</p> : <>
      <ul className="space-y-6">{data.reviews.map(review => <li key={review.id} className="rounded-lg border border-line bg-canvas p-5"><Link className="mb-3 inline-block break-all text-sm font-medium text-brand underline" to={`/leads/${review.qualification.leadId}?icpId=${review.qualification.icp.id}`}>{review.qualification.lead.contactName ?? review.qualification.lead.email}</Link><QualificationCard value={review.qualification} />{review.status === "pending" && <ReviewDecision review={review} onSaved={() => setAttempt(value => value + 1)} />}</li>)}</ul>
      {data.reviews.length === 0 && <p className="rounded-lg border border-line bg-canvas p-6 text-sm">No {status === "all" ? "saved" : status} reviews on this page.</p>}
      <div className="mt-5 flex gap-4 text-sm"><button className="underline disabled:opacity-40" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 10))}>Previous</button><span>Page {offset / 10 + 1}</span><button className="underline disabled:opacity-40" disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
    </>}
  </CrmPage>;
}
