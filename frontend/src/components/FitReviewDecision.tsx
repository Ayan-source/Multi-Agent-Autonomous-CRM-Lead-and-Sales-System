import { useState } from "react";
import { api } from "../api/client";
import type { Qualification } from "../Qualifications";

export function FitReviewDecision({ review, onSaved }: { review: { id: string; qualification: Qualification }; onSaved: () => void }) {
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function save(decision: "approved" | "rejected") {
    setBusy(true); setError("");
    try { await api(`/review-items/${review.id}`, "PATCH", { decision, reason }); onSaved(); }
    catch (error) { setError(error instanceof Error ? error.message : "Decision failed. Reload the queue."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4"><label className="block text-sm">Decision reason<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={2} disabled={busy} className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" /></label><div className="mt-3 flex flex-wrap gap-3"><button className="rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50" disabled={busy || !reason.trim() || review.qualification.stale} onClick={() => void save("approved")}>Approve fit review</button><button className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50" disabled={busy || !reason.trim()} onClick={() => void save("rejected")}>Reject fit review</button></div>{review.qualification.stale && <p className="mt-3 text-xs text-warning">Inputs changed. Requalify the lead before approval; this old item can still be rejected.</p>}{error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}</div>;
}

