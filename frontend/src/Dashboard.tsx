import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";
type Summary = { leads: number; qualified: number; contacted: number; replied: number; responses: number; opportunities: number; fitReviews: number; replyReviews: number; draftReviews: number; activeWorkflows: number; suppressed: number; generatedAt: string; qualificationPolicy: string };
export function Dashboard() {
  const [data, setData] = useState<Summary | null>(null); const [attempt, setAttempt] = useState(0); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController(); setError(""); setLoading(true);
    void api<{ summary: Summary }>("/dashboard/summary", "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData(value.summary); }).catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => { const refresh = () => setAttempt(value => value + 1); window.addEventListener("focus", refresh); return () => window.removeEventListener("focus", refresh); }, []);
  return <DashboardContent data={data} loading={loading} error={error} refresh={()=>setAttempt(value=>value+1)}/>;
}
export function DashboardContent({data,loading,error,refresh}:{data:Summary|null;loading:boolean;error:string;refresh:()=>void}) {
  const cards = data ? [
    { label: "Saved leads", value: data.leads, to: "/leads", detail: "Your contacts and their evidence" },
    { label: "Qualified leads", value: data.qualified, to: "/leads?filter=qualified", detail: "Current fit gate clear" },
    { label: "Simulated contacts", value: data.contacted, to: "/leads?filter=contacted", detail: "Distinct leads; no messages sent" },
    { label: "Leads with replies", value: data.replied, to: "/leads?filter=replied", detail: `${data.responses} simulated replies recorded` },
    { label: "Open opportunities", value: data.opportunities, to: "/leads?filter=opportunities", detail: "From simulated interested replies" },
    { label: "Active workflows", value: data.activeWorkflows, to: "/workflows?status=active", detail: "Queued or running" },
  ] : [];
  return <CrmPage title="Your sales workspace"><div className="mb-8 flex flex-wrap items-start justify-between gap-5"><p className="max-w-xl text-sm leading-7 text-muted">Research the right businesses, review the evidence, and track the next step. Contact and reply outcomes in this workspace are simulated.</p><Link to="/workflows" className="rounded-md bg-brand px-5 py-3 text-sm font-medium text-on-brand hover:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Start a workflow</Link></div>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-medium text-muted">Workspace totals</h2><button disabled={loading} className="text-sm text-brand underline disabled:opacity-50" onClick={refresh}>{loading ? "Refreshing..." : "Refresh totals"}</button></div>
    {error && <p role="alert" className="mb-5 rounded-md border border-danger bg-danger-soft p-4 text-sm text-danger">{error}</p>}
    {!data ? loading && <p role="status" className="py-8 text-sm">Loading workspace totals...</p> : <><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map(card => <Link key={card.label} to={card.to} className="rounded-lg border border-line bg-canvas p-5 transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><p className="text-xs font-medium text-muted">{card.label}</p><p className="my-3 text-4xl font-medium tracking-tight text-brand">{card.value}</p><p className="text-xs leading-5 text-muted">{card.detail}</p></Link>)}</div>
      <section className="mt-8 rounded-lg border border-line bg-canvas p-5"><h2 className="mb-4 text-lg font-medium">Needs your review</h2><div className="grid gap-3 sm:grid-cols-3">{[{ label: "Uncertain lead fit", count: data.fitReviews, to: "/reviews" }, { label: "Drafts to review", count: data.draftReviews, to: "/draft-reviews" }, { label: "Replies and follow-ups", count: data.replyReviews, to: "/reply-reviews" }].map(item => <Link className="flex items-center justify-between gap-3 rounded-md bg-paper p-4 text-sm hover:bg-paper" key={item.to} to={item.to}><span>{item.label}</span><span className="font-medium text-brand">{item.count}</span></Link>)}</div><p className="mt-4 text-xs text-muted">{data.suppressed} opted-out contacts remain blocked across workflows.</p></section>
      {data.leads === 0 && <section className="mt-6 rounded-lg border border-line bg-tint p-5"><h2 className="font-medium">Start with your business</h2><p className="my-3 text-sm leading-6 text-muted">Add a business profile, generate and select its ICP, then review company and contact research before importing leads.</p><Link to="/business-profiles" className="text-sm font-medium text-brand underline">Open business profiles</Link></section>}
      <p className="mt-6 text-xs text-muted">Updated {new Date(data.generatedAt).toLocaleString()}. Totals describe saved records, not conversion rates.</p><details className="mt-3 text-xs text-muted"><summary className="cursor-pointer">How qualified leads are counted</summary><p className="mt-2 leading-5">{data.qualificationPolicy}</p></details>
    </>}
  </CrmPage>;
}
