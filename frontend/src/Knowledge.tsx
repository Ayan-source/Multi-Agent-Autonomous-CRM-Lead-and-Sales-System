import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";
import { KnowledgeIndex } from "./KnowledgeIndex";
import { KnowledgeSearch } from "./KnowledgeSearch";

type Profile = { id: string; description: string };
type Source = { id: string; sourceName: string; version: string; sourceLocation: string; _count: { chunks: number } };
type Document = Omit<Source, "_count"> & { text: string; chunks: { id: string; position: number; text: string; startOffset: number; endOffset: number }[] };
const button = "rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const input = "mt-2 block w-full rounded-md border border-line bg-canvas p-3 text-sm";

export function Knowledge() {
  const [profiles, setProfiles] = useState<Profile[] | null>(null); const [profileId, setProfileId] = useState("");
  const [data, setData] = useState<{ documents: Source[]; nextOffset: number | null } | null>(null);
  const [document, setDocument] = useState<Document | null>(null); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api<{ profiles: Profile[] }>("/business-profiles?limit=100", "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setProfiles(value.profiles); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setDocument(null); setError("");
    if (profileId) void api<{ documents: Source[]; nextOffset: number | null }>(`/business-profiles/${profileId}/knowledge-documents?limit=10&offset=${offset}`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData(value); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [profileId, offset, attempt]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(true); setError("");
    try {
      const body = { sourceName: form.get("sourceName"), version: String(form.get("version") ?? "").trim() || "v1", sourceLocation: String(form.get("sourceLocation") ?? "").trim() || undefined, text: form.get("text") };
      const result = await api<{ document: Document }>(`/business-profiles/${profileId}/knowledge-documents`, "POST", body);
      setData(await api<{ documents: Source[]; nextOffset: number | null }>(`/business-profiles/${profileId}/knowledge-documents?limit=10&offset=${offset}`)); setDocument(result.document);
    } catch (error) { setError(error instanceof Error ? error.message : "Saving product knowledge failed."); }
    finally { setBusy(false); }
  }
  async function open(id: string) {
    setBusy(true); setError("");
    try { setDocument((await api<{ document: Document }>(`/knowledge-documents/${id}`)).document); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not open the source."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!document || !window.confirm("Delete this source version and all its saved passages?")) return;
    setBusy(true); setError("");
    try { await api(`/knowledge-documents/${document.id}`, "DELETE"); setAttempt(value => value + 1); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not delete the source."); }
    finally { setBusy(false); }
  }
  return <CrmPage title="Product knowledge"><p className="mb-6 text-sm leading-6 text-muted">Your business description and notes are prepared automatically when drafting. Add extra confirmed facts here, such as pricing, feature details or product policies, for the selected profile. Save a source, open its passages and use Prepare for search to test local retrieval. Use sources you are allowed to share; keep credentials and contact lists out. Each source version is preserved so its passages can be traced later.</p>
    {error && <p role="alert" className="mb-5 rounded-md border border-danger bg-danger-soft p-3 text-sm text-danger">{error}</p>}
    <label className="mb-6 block max-w-xl text-sm">Business profile<select className={input} value={profileId} disabled={!profiles || busy} onChange={event => { setProfileId(event.target.value); setOffset(0); }}><option value="">{profiles ? "Choose a business profile" : "Loading business profiles..."}</option>{profiles?.map(profile => <option key={profile.id} value={profile.id}>{profile.description.slice(0, 120)}</option>)}</select></label>
    {profiles?.length === 0 && <p className="text-sm"><Link className="text-brand underline" to="/business-profiles/new">Create a business profile</Link> before adding product knowledge.</p>}
    {profileId && <>
      <KnowledgeSearch key={profileId} profileId={profileId} />
      <form key={profileId} className="mb-8 space-y-4 rounded-lg border border-line bg-canvas p-5" onSubmit={event => void save(event)}><h2 className="font-medium">Add a source version</h2><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Source name<input className={input} name="sourceName" required maxLength={120} disabled={busy} /></label><label className="text-sm">Version<input className={input} name="version" defaultValue="v1" required maxLength={40} disabled={busy} /></label></div><label className="block text-sm">Source location (optional)<input className={input} name="sourceLocation" maxLength={500} placeholder="For example: product-guide.md, section 2" disabled={busy} /></label><label className="block text-sm">Product facts or guidelines<textarea className={input} name="text" rows={8} required maxLength={20000} disabled={busy} /></label><p className="text-xs text-muted">Use a new version when content changes. Saving the same unchanged version again reuses its source and passages.</p><button className={button} disabled={busy}>{busy ? "Working..." : "Save source"}</button></form>
      {!data ? !error && <p role="status">Loading saved sources...</p> : <section><h2 className="mb-4 font-medium">Saved sources</h2>{data.documents.length ? <ul className="space-y-3">{data.documents.map(source => <li key={source.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-canvas p-4"><div><h3 className="text-sm font-medium">{source.sourceName} · {source.version}</h3><p className="mt-1 break-words text-xs text-muted">{source.sourceLocation} · {source._count.chunks} passages</p></div><button className="text-sm text-brand underline disabled:opacity-50" disabled={busy} onClick={() => void open(source.id)}>View passages</button></li>)}</ul> : <p className="text-sm text-muted">No sources on this page.</p>}<div className="my-5 flex gap-4 text-sm"><button className="underline disabled:opacity-40" disabled={offset === 0 || busy} onClick={() => setOffset(Math.max(0, offset - 10))}>Previous</button><span>Page {offset / 10 + 1}</span><button className="underline disabled:opacity-40" disabled={data.nextOffset === null || busy} onClick={() => setOffset(data.nextOffset!)}>Next</button></div></section>}
      {document && <section className="mt-6 rounded-lg border border-line bg-canvas p-5"><div className="mb-4 flex flex-wrap justify-between gap-3"><h2 className="font-medium">{document.sourceName} · {document.version}</h2><button className="text-sm text-danger underline disabled:opacity-50" disabled={busy} onClick={() => void remove()}>Delete this version</button></div><p className="mb-5 break-words text-xs text-muted">Source: {document.sourceLocation}</p><KnowledgeIndex key={document.id} documentId={document.id} /><ol className="space-y-4">{document.chunks.map(passage => <li key={passage.id} className="rounded-md border border-line bg-canvas p-4"><p className="mb-3 text-xs text-muted">Passage {passage.position + 1} · Source characters {passage.startOffset + 1}–{passage.endOffset}</p><p className="whitespace-pre-wrap break-words text-sm leading-6">{passage.text}</p></li>)}</ol></section>}
    </>}
  </CrmPage>;
}
