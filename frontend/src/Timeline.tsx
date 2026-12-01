import { useEffect, useState } from "react";
import { api } from "./api/client";
type Data = { events: { id: string; type: string; at: string; summary: string; simulated: boolean }[]; nextOffset: number | null; olderEventsOmitted: boolean };
export function LeadTimeline({ leadId, refreshKey }: { leadId: string; refreshKey: number }) {
  const [data, setData] = useState<Data | null>(null); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0); const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setError("");
    void api<Data>(`/leads/${leadId}/activities?limit=20&offset=${offset}`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData(value); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [leadId, offset, attempt, refreshKey]);
  return <section className="my-5 rounded-lg border border-line bg-canvas p-6" aria-labelledby="timeline-title"><div className="mb-5 flex flex-wrap justify-between gap-3"><h2 id="timeline-title" className="font-medium">Activity timeline</h2><button className="text-sm text-brand underline" onClick={() => setAttempt(value => value + 1)}>Refresh timeline</button></div>{error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}{!data ? !error && <p role="status">Loading activity...</p> : <><ol className="border-l border-line pl-5">{data.events.map(event => <li key={event.id} className="relative pb-6 last:pb-1"><span aria-hidden="true" className="absolute -left-[25px] top-1.5 size-2 rounded-full bg-brand" /><p className="text-sm leading-6">{event.summary}{event.simulated && <span className="ml-2 rounded bg-tint px-2 py-1 text-[10px] font-medium text-brand">SIMULATED</span>}</p><time className="mt-1 block text-xs text-muted">{new Date(event.at).toLocaleString()}</time></li>)}</ol>{!data.events.length && <p className="text-sm text-muted">No recorded actions for this lead yet.</p>}<div className="mt-5 flex gap-4 text-sm"><button className="underline disabled:opacity-40" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 20))}>Newer</button><button className="underline disabled:opacity-40" disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Older</button></div>{data.olderEventsOmitted && <p className="mt-3 text-xs text-muted">Showing the latest 500 recorded events.</p>}</>}</section>;
}
