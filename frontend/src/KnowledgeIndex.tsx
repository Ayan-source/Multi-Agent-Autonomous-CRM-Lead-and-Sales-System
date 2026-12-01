import { useEffect, useState } from "react";
import { api } from "./api/client";

type Index = { indexedChunks: number; totalChunks: number; written?: number; reused?: number };
export function KnowledgeIndex({ documentId }: { documentId: string }) {
  const [status, setStatus] = useState<Index | null>(null); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setStatus(null); setError("");
    void api<{ index: Index }>(`/knowledge-documents/${documentId}/index`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setStatus(value.index); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [documentId, attempt]);
  async function prepare() {
    setBusy(true); setError("");
    try { setStatus((await api<{ index: Index }>(`/knowledge-documents/${documentId}/index`, "POST", {})).index); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not prepare these passages."); }
    finally { setBusy(false); }
  }
  const ready = !!status && status.totalChunks > 0 && status.indexedChunks === status.totalChunks;
  return <div className="mb-5 rounded-md border border-brand/15 bg-paper p-4"><h3 className="text-sm font-medium">Search preparation</h3>
    <p className="mt-2 text-xs leading-5 text-muted">Prepares saved passages locally for semantic search. Already prepared passages are reused. Opening this source only reads its preparation status.</p>
    {status && <p className="mt-2 text-xs" role="status">{status.indexedChunks}/{status.totalChunks} passages prepared for the current model.</p>}
    <div className="mt-3 flex flex-wrap items-center gap-4"><button className="rounded-md bg-brand px-3 py-2 text-sm text-on-brand disabled:opacity-50" disabled={!status || busy || ready} onClick={() => void prepare()}>{busy ? "Preparing locally..." : ready ? "Prepared" : "Prepare for search"}</button><button className="text-xs text-brand underline disabled:opacity-50" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Reload status</button></div>
    {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
  </div>;
}
