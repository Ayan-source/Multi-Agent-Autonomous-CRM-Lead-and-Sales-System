import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import type { Qualification } from "./Qualifications";
import { SimulatedContact } from "./SimulatedContact";
import { CrmPage } from "./components/CrmPage";

type Citation = { chunkId: string; documentId: string; sourceName: string; version: string; sourceLocation: string };
type RetrievalEvidence = { profileId: string; icpId: string; description: string; question: string; status: string; embeddingModel: string | null; dimensions: number | null;
  passages: (Citation & { text: string; position: number; similarity: number })[] };
export type Draft = { responseId?: string | null; generationInterrupted?: boolean; canWriteManualReply?: boolean; canRetryFollowUp?: boolean; id: string; status: string; subject: string; body: string; tone: string; stale: boolean; suppressed: boolean; canApprove: boolean; canSimulate: boolean; errorCode: string | null; createdAt: string; reviewReason: string | null;
  grounding: { status: string; reason?: string; claims?: { text: string; citations: Citation[] }[]; retrievalEvidence?: RetrievalEvidence } };
const button = "rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
export function ProductContextProof({ grounding }: { grounding: Draft["grounding"] }) {
  const evidence = grounding.retrievalEvidence;
  const cited = new Set(grounding.claims?.flatMap(claim => claim.citations.map(citation => citation.chunkId)) ?? []);
  return <details className="mt-4 rounded-md border border-line p-4 text-sm"><summary className="cursor-pointer font-medium text-brand">Product context used</summary>
    {grounding.status === "human_authored" && <p className="mt-3 text-xs text-warning">This reply was written by a human. These are the earlier retrieval results; they do not verify the human-written message.</p>}
    {!evidence ? <p className="mt-3 text-xs text-muted">This older draft has no saved retrieval snapshot. Its supporting citations are listed below; generate a new draft to inspect retrieved passages.</p> : <div className="mt-4 space-y-4">
      <div><Link className="text-brand underline" to={`/business-profiles/${evidence.profileId}`}>Source business profile</Link><p className="mt-2 whitespace-pre-wrap break-words leading-6">{evidence.description}</p></div>
      <p className="text-xs text-muted">Snapshot retrieved for this draft{evidence.embeddingModel ? ` using ${evidence.embeddingModel}${evidence.dimensions ? ` (${evidence.dimensions} dimensions)` : ""}` : ""}. Retrieval does not independently verify the product facts.</p>
      {evidence.passages.length ? evidence.passages.map((passage, index) => <div key={passage.chunkId} className="rounded-md border border-line bg-paper p-4"><div className="flex flex-wrap justify-between gap-2 text-xs"><span className="font-medium">Retrieved passage {index + 1} · {cited.has(passage.chunkId) ? "Cited in this draft" : "Retrieved; not cited"}</span><span className="text-muted">Similarity {passage.similarity.toFixed(3)} (not a confidence score)</span></div><p className="mt-3 whitespace-pre-wrap break-words leading-6">{passage.text}</p><p className="mt-3 break-words text-xs text-muted">{passage.sourceName} · {passage.version} · Passage {passage.position + 1}</p><p className="mt-1 break-words text-xs text-muted">{passage.sourceLocation}</p><details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">Source references</summary><p className="mt-2 break-all">Document: {passage.documentId}<br />Chunk: {passage.chunkId}</p></details></div>) : <p className="text-xs text-warning">No product passages were retrieved ({evidence.status.replaceAll("_", " ")}). This draft has no retrieved product context.</p>}
      <details className="text-xs text-muted"><summary className="cursor-pointer">Retrieval question and ICP reference</summary><p className="mt-2 whitespace-pre-wrap break-words">{evidence.question}</p><p className="mt-2 break-all">ICP: {evidence.icpId}</p></details>
    </div>}
  </details>;
}
export function DraftCard({ draft, saved }: { draft: Draft; saved: () => void }) {
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [humanMessage,setHumanMessage]=useState("");const [humanReason,setHumanReason]=useState("");
  const handoff=Boolean(draft.responseId&&["held","failed"].includes(draft.status));
  async function saveHumanReply() {
    setBusy(true);setError("");
    try {await api(`/outreach-drafts/${draft.id}/manual-reply`,"PUT",{body:humanMessage,reason:humanReason});setHumanMessage("");setHumanReason("");saved();}
    catch(error){setError(error instanceof Error?error.message:"Saving your reply failed.");}
    finally{setBusy(false);}
  }
  async function review(decision: "approved" | "rejected") {
    setBusy(true); setError("");
    try { await api(`/outreach-drafts/${draft.id}/review`, "PATCH", { decision, reason }); saved(); }
    catch (error) { setError(error instanceof Error ? error.message : "Saving the decision failed."); }
    finally { setBusy(false); }
  }
  async function retryFollowUp() {
    setBusy(true); setError("");
    try { await api(`/responses/${draft.responseId}/follow-up`, "POST", { retryDraftId: draft.id }); saved(); }
    catch (error) { setError(error instanceof Error ? error.message : "Retry failed."); }
    finally { setBusy(false); }
  }
  return <article className="rounded-lg border border-line bg-canvas p-5"><div className="mb-3 flex flex-wrap justify-between gap-3"><h3 className="font-medium">{draft.generationInterrupted ? "Draft generation interrupted" : handoff ? "Your reply is needed" : draft.subject || "Generating draft"}</h3><span className="text-xs text-muted">{draft.generationInterrupted ? "interrupted" : draft.status.replaceAll("_", " ")}</span></div>
    {draft.responseId && <p className="mb-3 text-xs text-brand">{draft.grounding.status==="human_authored"?"Human-written follow-up. Its contents are not verified by the AI.":"ResponseAgent follow-up draft, based on the saved reply and product sources."}</p>}{draft.suppressed && <p className="mb-3 text-sm text-danger">This contact opted out. Outreach is blocked.</p>}
    {draft.stale && !draft.suppressed && <p className="mb-3 text-sm text-warning">Lead fit, ICP or product sources changed. Generate a new draft before approval or contact.</p>}
    <p className="whitespace-pre-wrap break-words text-sm leading-7">{draft.generationInterrupted ? "This attempt did not finish within two minutes. Reload only reads its saved status; it does not restart generation." : handoff ? "ResponseAgent could not prepare a supported reply. Please write the answer yourself below, or add confirmed product information and retry. This notice is for you; it is not a customer-facing message." : draft.body || "Preparing product context and generating the reply. The saved status refreshes automatically while this page is open."}</p>
    {draft.responseId&&draft.status==="pending_review"&&<p role="status" className="mt-3 rounded-md bg-tint p-3 text-sm text-brand">Your reply draft is ready. Read the message, add a review reason and approve it. You can then record simulated contact; no real message is sent.</p>}
    {draft.canWriteManualReply&&<div className="mt-4 space-y-3 rounded-md border border-line p-4"><h4 className="text-sm font-medium">Write the reply yourself</h4><label className="block text-sm">Your reply<textarea className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" rows={4} maxLength={4000} value={humanMessage} disabled={busy} onChange={event=>setHumanMessage(event.target.value)}/></label><label className="block text-sm">Why this answer is correct<textarea className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" rows={2} maxLength={1000} value={humanReason} disabled={busy} onChange={event=>setHumanReason(event.target.value)}/></label><p className="text-xs text-muted">Saved as human-written, without a model call. You must approve the saved reply separately.</p><button className={button} disabled={busy||!humanMessage.trim()||!humanReason.trim()} onClick={()=>void saveHumanReply()}>{busy?"Saving...":"Save my reply for approval"}</button></div>}
    {draft.canRetryFollowUp && <div className="mt-4"><p className="mb-2 text-xs text-muted">An explicit retry may make one model request. Nothing is sent or approved automatically.</p><button className={button} disabled={busy} onClick={()=>void retryFollowUp()}>{busy ? "Preparing follow-up..." : "Retry ResponseAgent follow-up"}</button></div>}
    <ProductContextProof grounding={draft.grounding} />
    <details className="mt-4 text-sm"><summary className="cursor-pointer text-brand">Supporting product sources</summary><div className="mt-3 space-y-3">{draft.grounding.claims?.filter(claim => claim.citations.length).map((claim, index) => <div key={index} className="border-l-2 border-line pl-3"><p className="text-ink">{claim.text}</p>{claim.citations.map(source => <div key={source.chunkId} className="mt-2 text-xs text-muted"><Link to="/knowledge" className="text-brand underline">{source.sourceName} · {source.version}</Link><span className="ml-2 break-all">{source.sourceLocation}</span></div>)}</div>)}{draft.grounding.reason && <p className="text-xs text-muted">{draft.grounding.reason}</p>}</div></details>
    {draft.errorCode && <p className="mt-3 text-sm text-warning">Draft held or unavailable: {draft.errorCode.replaceAll("_", " ")}. Check the inputs and try a new generation.</p>}
    {draft.reviewReason && <p className="mt-4 text-xs text-muted">Saved review: {draft.reviewReason}</p>}
    {["pending_review", "held", "failed"].includes(draft.status) && <div className="mt-5 border-t border-line pt-4"><label className="block text-sm">Review reason<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={2} disabled={busy} className="mt-2 block w-full rounded-md border border-line p-3" /></label><div className="mt-3 flex flex-wrap gap-3">{!handoff&&<button className={button} disabled={busy || !reason.trim() || !draft.canApprove} onClick={() => void review("approved")}>Approve draft</button>}<button className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50" disabled={busy || !reason.trim()} onClick={() => void review("rejected")}>Reject draft</button></div></div>}
    {draft.status === "approved" && <SimulatedContact draft={draft} />}
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
  </article>;
}

export function ResponseFollowUp({draftId,saved}:{draftId:string;saved:()=>void}) {
  const [open,setOpen]=useState(false);const [draft,setDraft]=useState<Draft|null>(null);const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();setLoading(true);setError("");
    void api<{draft:Draft}>(`/outreach-drafts/${draftId}`,"GET",undefined,controller.signal).then(value=>{if(!controller.signal.aborted)setDraft(value.draft);}).catch(error=>{if(!controller.signal.aborted)setError(error.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[open,draftId,attempt]);
  useEffect(()=>{if(!open||loading||draft?.status!=="generating"||draft.generationInterrupted)return;const timer=setTimeout(()=>setAttempt(value=>value+1),3000);return()=>clearTimeout(timer);},[open,loading,draft]);
  return <div className="mt-3"><button className="text-xs text-brand underline" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>{open?"Hide ResponseAgent follow-up draft":"View ResponseAgent follow-up draft"}</button>{open&&<div className="mt-3"><button disabled={loading} className="mb-3 text-xs text-brand underline disabled:opacity-50" onClick={()=>setAttempt(value=>value+1)}>{loading?"Reloading follow-up...":"Reload this follow-up"}</button>{error&&<p role="alert" className="mb-3 text-sm text-danger">{error}</p>}{draft&&<DraftCard draft={draft} saved={()=>{setAttempt(value=>value+1);saved();}}/>}{!draft&&loading&&<p role="status" className="text-sm">Loading the saved reply draft...</p>}</div>}</div>;
}

export function OutreachPanel({ leadId }: { leadId: string }) {
  const [data, setData] = useState<{ drafts: Draft[]; nextOffset: number | null } | null>(null); const [qualifications, setQualifications] = useState<Qualification[]>([]);
  const [qualificationId, setQualificationId] = useState(""); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [loading,setLoading]=useState(false); const [refreshedAt,setRefreshedAt]=useState("");
  const requestId = useRef(crypto.randomUUID());
  useEffect(() => {
    const controller = new AbortController(); setError(""); setLoading(true);
    void Promise.allSettled([api<{ drafts: Draft[]; nextOffset: number | null }>(`/leads/${leadId}/outreach-drafts?limit=5&offset=${offset}`, "GET", undefined, controller.signal), api<{ qualifications: Qualification[] }>(`/leads/${leadId}/qualifications?limit=100`, "GET", undefined, controller.signal)])
      .then(([drafts, results]) => { if (!controller.signal.aborted) {
        if(drafts.status==="fulfilled") {setData(drafts.value);setRefreshedAt(new Date().toLocaleTimeString());}
        if(results.status==="fulfilled") setQualifications(results.value.qualifications);
        const errors=[drafts,results].filter(result=>result.status==="rejected").map(result=>result.status==="rejected"?String(result.reason?.message??"Reload failed."):"");
        setError(errors.join(" "));
      } }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return () => controller.abort();
  }, [leadId, offset, attempt]);
  useEffect(()=>{
    if(loading || !data?.drafts.some(draft=>draft.status==="generating"&&!draft.generationInterrupted))return;
    const timer=setTimeout(()=>setAttempt(value=>value+1),3000);
    return()=>clearTimeout(timer);
  },[data,loading]);
  const eligible = qualifications.filter(value => !value.stale && value.gate.status === "ready" && (value.category === "High Fit" || value.reviewItem?.status === "approved"));
  async function generate() {
    setBusy(true); setError("");
    try {
      await api(`/leads/${leadId}/outreach-drafts`, "POST", { qualificationId, requestId: requestId.current });
      requestId.current = crypto.randomUUID(); setOffset(0); setAttempt(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "Generating a draft failed."); }
    finally { setBusy(false); }
  }
  return <section id="outreach-drafts" className="my-5 rounded-lg border border-line bg-canvas p-6" aria-labelledby="outreach-title"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="outreach-title" className="font-medium">Outreach drafts</h2><button disabled={loading} className="text-sm text-brand underline disabled:opacity-50" onClick={() => setAttempt(value => value + 1)}>{loading ? "Reloading drafts and fit checks..." : "Reload drafts and fit checks"}</button></div>{refreshedAt&&<p role="status" className="mt-2 text-xs text-muted">Saved drafts refreshed at {refreshedAt}. Reloading does not make a model request.</p>}<p className="mt-2 text-sm leading-6 text-muted">Your saved business description and notes are prepared automatically as product sources. Extra Product knowledge documents are optional. Generate a short message from an eligible fit assessment; this can make one model request. Every AI or human-written draft needs your approval.</p>
    <div className="my-5 flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-sm">Eligible qualification<select value={qualificationId} disabled={busy} onChange={event => { setQualificationId(event.target.value); requestId.current = crypto.randomUUID(); }} className="mt-2 block w-full rounded-md border border-line bg-canvas p-3"><option value="">Choose a saved fit assessment</option>{eligible.map(value => <option key={value.id} value={value.id}>{value.icp.profile.description.slice(0, 70)} · {value.score}/100 · {new Date(value.createdAt).toLocaleString()}</option>)}</select></label><button className={button} disabled={busy || !eligible.some(value => value.id === qualificationId) || data?.drafts.some(draft => draft.suppressed)} onClick={() => void generate()}>{busy ? "Generating..." : "Generate draft"}</button></div>
    {!eligible.length && <p className="mb-4 text-sm text-muted">Qualify this lead and resolve any fit reviews, then reload this section.</p>}
    {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
    {!data ? !error && <p role="status">Loading drafts...</p> : <><div className="space-y-4">{data.drafts.map(draft => <DraftCard key={draft.id} draft={draft} saved={() => setAttempt(value => value + 1)} />)}</div>{!data.drafts.length && <p className="text-sm text-muted">No drafts saved for this lead yet.</p>}<div className="mt-4 flex gap-4 text-sm"><button disabled={!offset || busy} className="underline disabled:opacity-40" onClick={() => setOffset(Math.max(0, offset - 5))}>Previous</button><button disabled={data.nextOffset === null || busy} className="underline disabled:opacity-40" onClick={() => setOffset(data.nextOffset!)}>Next</button></div></>}
  </section>;
}

export function DraftReviews() {
  const [data,setData]=useState<{drafts:(Draft & {lead:{id:string;email:string;contactName:string|null}})[];nextOffset:number|null}|null>(null);
  const [offset,setOffset]=useState(0); const [attempt,setAttempt]=useState(0); const [error,setError]=useState("");
  useEffect(()=>{const controller=new AbortController();setData(null);setError("");
    void api<NonNullable<typeof data>>(`/outreach-drafts/reviews?limit=10&offset=${offset}`,"GET",undefined,controller.signal).then(value=>{if(!controller.signal.aborted)setData(value);}).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return()=>controller.abort();},[offset,attempt]);
  return <CrmPage title="Draft reviews"><p className="mb-5 text-sm text-muted">Pending outreach and response drafts, including held or failed drafts that need attention. Approving fit does not approve a message.</p><button className="mb-5 text-sm text-brand underline" onClick={()=>setAttempt(value=>value+1)}>Reload draft reviews</button>{error?<p role="alert" className="text-sm text-danger">{error}</p>:!data?<p role="status">Loading draft reviews...</p>:<><div className="space-y-5">{data.drafts.map(draft=><section key={draft.id}><Link className="mb-2 inline-block text-sm text-brand underline" to={`/leads/${draft.lead.id}#outreach-drafts`}>{draft.lead.contactName??draft.lead.email}</Link><DraftCard draft={draft} saved={()=>setAttempt(value=>value+1)}/></section>)}</div>{!data.drafts.length&&<p>No drafts need review on this page.</p>}<div className="mt-5 flex gap-4"><button className="text-sm underline disabled:opacity-40" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-10))}>Previous</button><button className="text-sm underline disabled:opacity-40" disabled={data.nextOffset===null} onClick={()=>setOffset(data.nextOffset!)}>Next</button></div></>}</CrmPage>;
}
