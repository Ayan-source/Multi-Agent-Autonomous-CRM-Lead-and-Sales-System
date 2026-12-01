import { useState, type FormEvent } from "react";
import { api } from "./api/client";

type Passage = { chunkId: string; documentId: string; sourceName: string; version: string; sourceLocation: string; text: string; position: number; startOffset: number; endOffset: number; similarity: number };
type Result = { status: string; passages: Passage[]; sourceCount: number; preparedSources: number; unpreparedSources: { documentId: string; sourceName: string; version: string }[]; policy: { minSimilarity: number } };
const messages: Record<string, string> = {
  no_sources: "No product sources are saved for this business profile yet.",
  not_prepared: "Prepare the latest source versions for search first. Open each source below and use Prepare for search.",
  no_match: "No sufficiently similar prepared passages were found. Try a question covered by your product sources, or add a relevant source.",
};
export function KnowledgeSearch({ profileId }: { profileId: string }) {
  const [question, setQuestion] = useState(""); const [limit, setLimit] = useState(5);
  const [result, setResult] = useState<Result | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    try { setResult((await api<{ result: Result }>("/knowledge/search", "POST", { profileId, question, limit })).result); }
    catch (error) { setError(error instanceof Error ? error.message : "Knowledge search failed."); }
    finally { setBusy(false); }
  }
  return <section className="mb-8 rounded-lg border border-brand/15 bg-paper p-5" aria-labelledby="knowledge-search-title">
    <h2 id="knowledge-search-title" className="font-medium">Search product knowledge</h2>
    <p className="mt-2 text-sm leading-6 text-muted">Find supporting passages from this profile's prepared sources. Search uses the newest saved version of each source and runs locally; it does not generate an answer or call Hunter/Groq.</p>
    <form className="mt-4 space-y-4" onSubmit={event => void search(event)}><label className="block text-sm">Question<textarea className="mt-2 block w-full rounded-md border border-line bg-canvas p-3" rows={2} required maxLength={1000} value={question} disabled={busy} onChange={event => setQuestion(event.target.value)} placeholder="For example: How does this product help track stock?" /></label><div className="flex flex-wrap items-center gap-4"><label className="text-sm">Maximum passages<select value={limit} onChange={event => setLimit(Number(event.target.value))} disabled={busy} className="ml-3 rounded-md border border-line bg-canvas p-2">{[3, 5, 10].map(value => <option key={value}>{value}</option>)}</select></label><button className="rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50" disabled={busy || !question.trim()}>{busy ? "Searching locally..." : "Find passages"}</button></div></form>
    {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
    {result && <div className="mt-5"><p role="status" className="mb-4 text-sm">{result.status === "matched" ? `${result.passages.length} matching passage(s).` : messages[result.status] ?? "No passages returned."}</p>
      {result.unpreparedSources.length > 0 && <div className="mb-4 rounded-md border border-warning bg-warning-soft p-3 text-xs text-warning"><p>{result.preparedSources}/{result.sourceCount} current sources are prepared. These versions still need preparation:</p><ul className="mt-2 list-inside list-disc">{result.unpreparedSources.map(source => <li key={source.documentId}>{source.sourceName} · {source.version}</li>)}</ul><p className="mt-2">Earlier prepared versions are not substituted.</p></div>}
      <ul className="space-y-3">{result.passages.map(passage => <li key={passage.chunkId} className="rounded-md border border-line bg-canvas p-4"><h3 className="text-sm font-medium">{passage.sourceName} · {passage.version}</h3><p className="mt-1 break-words text-xs text-muted">{passage.sourceLocation} · Passage {passage.position + 1} · Characters {passage.startOffset + 1}–{passage.endOffset}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{passage.text}</p><p className="mt-3 text-xs text-muted">Similarity: {passage.similarity.toFixed(3)}. This is a relevance score, not a fact-confidence or accuracy percentage.</p></li>)}</ul>
    </div>}
  </section>;
}
