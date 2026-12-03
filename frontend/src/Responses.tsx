import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import { ResponseFollowUp } from "./Outreach";
type Reply = { id: string; text: string; classification: string; suggestedClassification: string | null; evidence: string | null; createdAt: string; followUpDrafts?: { id: string; status: string }[]; followUpReview: { status: string; reason?: string | null } | null };
type Data = { responses: Reply[]; nextOffset: number | null; suppressed: boolean; stage: string; simulatedContacts: { id: string; createdAt: string; details: { subject?: string } }[] };
const label = (value: string) => value.replaceAll("_", " ");
export function ResponsesPanel({ leadId, changed }: { leadId: string; changed?: () => void }) {
  const [data, setData] = useState<Data | null>(null); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState(""); const [activityId, setActivityId] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const requestId = useRef(crypto.randomUUID());
  const [notice,setNotice]=useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api<Data>(`/leads/${leadId}/responses?limit=10&offset=${offset}`, "GET", undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) { setData(value); setActivityId(current => value.simulatedContacts.some(item => item.id === current) ? current : value.simulatedContacts[0]?.id ?? ""); }
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [leadId, offset, attempt]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const saved=await api<{response:{followUpPreparationError?:string}}>(`/leads/${leadId}/responses`, "POST", { requestId: requestId.current, activityId, text });
      setNotice(saved.response.followUpPreparationError??"Reply saved. Review any generated response draft above before simulating contact.");
      requestId.current = crypto.randomUUID(); setText(""); setOffset(0); setAttempt(value => value + 1); changed?.();
    } catch (error) { setError(error instanceof Error ? error.message : "Saving the reply failed."); }
    finally { setBusy(false); }
  }
  return <section className="my-5 rounded-lg border border-line bg-canvas p-6" aria-labelledby="reply-title"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="reply-title" className="font-medium">Simulated replies</h2><button className="text-sm text-brand underline" onClick={() => { setError(""); setAttempt(value => value + 1); }}>Reload replies and contacts</button></div><p className="mt-2 text-sm leading-6 text-muted">Enter a demo reply to a recorded simulated contact. No inbox is connected. ResponseAgent classifies clear product questions and prepares a sourced follow-up when facts support an answer; otherwise it hands the reply to you. Uncertain replies need intent review; every draft still needs your approval. Clear opt-outs block later outreach.</p>
    {notice&&<p role="status" className="mt-3 text-sm text-muted">{notice}</p>}
    {data?.suppressed && <p className="mt-4 rounded-md bg-danger-soft p-3 text-sm text-danger">Opted out · New drafts and simulated contact are blocked.</p>}
    {error && <p role="alert" className="my-4 text-sm text-danger">{error}</p>}
    {data && <><form onSubmit={event => void submit(event)} className="my-5 space-y-4"><label className="block text-sm">Simulated contact<select className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" value={activityId} disabled={busy} onChange={event => { setActivityId(event.target.value); requestId.current = crypto.randomUUID(); }}><option value="">Choose a recorded contact</option>{data.simulatedContacts.map(activity => <option key={activity.id} value={activity.id}>{activity.details.subject ?? "Simulated contact"} · {new Date(activity.createdAt).toLocaleString()}</option>)}</select></label><label className="block text-sm">Demo reply<textarea maxLength={4000} rows={3} required className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" value={text} disabled={busy} onChange={event => { setText(event.target.value); requestId.current = crypto.randomUUID(); }} /></label><button disabled={busy || !activityId || !text.trim()} className="rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50">{busy ? "Saving..." : "Save simulated reply"}</button></form>
      {!data.simulatedContacts.length && <p className="mb-4 text-sm text-muted">Approve a supported draft and simulate contact first, then reload this section.</p>}
      <ul className="space-y-3">{data.responses.map(reply => <li key={reply.id} className="rounded-md border border-line bg-canvas p-4"><div className="flex flex-wrap justify-between gap-3 text-xs text-muted"><span className="font-medium text-brand">{label(reply.classification)} · simulated</span><time>{new Date(reply.createdAt).toLocaleString()}</time></div><p className="mt-3 whitespace-pre-wrap break-words text-sm">{reply.text}</p>{reply.suggestedClassification && <p className="mt-3 text-xs text-muted">{reply.classification === "review_needed" ? `Model suggestion: ${label(reply.suggestedClassification)}. Needs review.` : `${reply.followUpReview?.reason?.startsWith("Automatically resolved") ? "ResponseAgent classified" : "Saved intent"}: ${label(reply.classification)}.`}{reply.evidence ? ` Evidence: ${reply.evidence}` : ""}</p>}{reply.followUpReview?.status === "pending" && <Link to="/reply-reviews" className="mt-3 inline-block text-xs text-brand underline">Reply review: {reply.followUpReview.status}</Link>}{reply.classification==="product_question"&&!reply.followUpDrafts?.length&&<button className="mt-3 block text-xs text-brand underline" disabled={busy} onClick={()=>{setBusy(true);void api(`/responses/${reply.id}/follow-up`,"POST",{}).then(()=>{setAttempt(value=>value+1);changed?.();}).catch(error=>setError(error.message)).finally(()=>setBusy(false));}}>Prepare product follow-up draft</button>}{reply.followUpDrafts?.[0] && <ResponseFollowUp key={reply.followUpDrafts[0].id} draftId={reply.followUpDrafts[0].id} saved={()=>{setAttempt(value=>value+1);changed?.();}}/>}</li>)}</ul>
      <div className="mt-4 flex gap-4 text-sm"><button disabled={!offset} className="underline disabled:opacity-40" onClick={() => setOffset(Math.max(0, offset - 10))}>Previous</button><button disabled={data.nextOffset === null} className="underline disabled:opacity-40" onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
    </>}{!data && !error && <p role="status" className="mt-4 text-sm">Loading replies...</p>}
  </section>;
}
