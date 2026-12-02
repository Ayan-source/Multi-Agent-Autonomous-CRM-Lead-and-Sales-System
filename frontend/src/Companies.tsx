import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";

type Suggestion = { domain: string; name: string | null; prospectId: string | null; sourceEvidence: { endpoint: string; domain: string; organization: string | null } };
type Search = { id: string; companies: Suggestion[]; source: "live" | "cached" | "saved"; retrievedAt: string; expiresAt: string | null; stale: boolean; appliedFilters: Record<string, unknown> | null };
type SavedCompany = { id: string; domain: string; name: string | null; reviewedAt: string; retrievedAt: string; provider: string };
const button = "rounded-md bg-brand px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const secondary = "rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50";

export function CompanySearchPanel({ profileId }: { profileId: string }) {
  const [result, setResult] = useState<Search | null>(null);
  const [limit, setLimit] = useState(100);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setResult(null); setError(""); setNotice("");
    void api<{ search: Search | null }>(`/company-searches?profileId=${profileId}`, "GET", undefined, controller.signal).then(saved => { if (!controller.signal.aborted) setResult(saved.search); })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [profileId, attempt]);
  async function find(refresh: boolean) {
    if (refresh && !window.confirm("Request fresh company results from Hunter? Discovery uses no Hunter credits. Contact lookup is separate.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const data = await api<{ search: Search }>("/company-searches", "POST", { profileId, limit, refresh });
      setResult(data.search);
    } catch (error) { setError(error instanceof Error ? error.message : "Company search failed."); }
    finally {
      setBusy(false);
    }
  }
  async function save(company: Suggestion) {
    if (!result) return;
    setSaving(company.domain); setError("");
    try {
      const data = await api<{ company: SavedCompany }>(`/company-searches/${result.id}/companies`, "POST", { domain: company.domain });
      setResult(current => current ? { ...current, companies: current.companies.map(item => item.domain === company.domain ? { ...item, prospectId: data.company.id } : item) } : current);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save this company."); }
    finally { setSaving(null); }
  }
  async function saveAll() {
    if (!result || saving || busy) return;
    setSaving("all"); setError(""); setNotice("");
    try {
      const data = await api<{ savedCount: number; alreadySavedCount: number; companies: { id: string; domain: string }[] }>(`/company-searches/${result.id}/companies/bulk`, "POST", {});
      const saved = new Map(data.companies.map(company => [company.domain, company.id]));
      setResult(current => current?.id === result.id ? { ...current, companies: current.companies.map(company => ({ ...company, prospectId: saved.get(company.domain) ?? company.prospectId })) } : current);
      setNotice(`${data.savedCount} companies saved; ${data.alreadySavedCount} already saved. No Hunter request was made.`);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save all companies."); }
    finally { setSaving(null); }
  }
  return <section className="my-7 rounded-lg border border-brand/15 bg-paper p-5" aria-labelledby="company-search-title">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 id="company-search-title" className="font-medium">Find companies for the selected ICP</h3><Link to="/companies" className="text-sm text-brand underline">Saved companies</Link></div>
    <p className="mb-4 text-sm text-muted">Recent results are reused when available. Opening this page never starts a Hunter search. Save companies individually or save the full result list; contacts are a separate step.</p>
    <p className="mb-4 text-xs text-muted">Company discovery uses no Hunter credits. Up to 100 companies per search; contact lookup may use credits.</p>
    <div className="mb-4 flex flex-wrap items-end gap-3"><label className="text-sm">Maximum companies<select value={limit} onChange={event => setLimit(Number(event.target.value))} disabled={busy} className="ml-3 rounded-md border border-line bg-canvas p-2">{[10, 25, 50, 100].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <button className={button} disabled={loading || busy || !!saving} onClick={() => void find(false)}>{busy ? "Searching..." : "Find companies"}</button>
      <button className={secondary} disabled={loading || busy || !!saving} onClick={() => void find(true)}>Refresh from Hunter</button>
      <button className={secondary} disabled={loading || busy || !!saving || !result?.companies.some(company => !company.prospectId)} onClick={() => void saveAll()}>{saving === "all" ? "Saving companies..." : "Save all companies"}</button>
    </div>
    {error && <p className="mb-4 rounded-md border border-danger bg-danger-soft p-3 text-sm text-danger" role="alert">{error}</p>}
    {notice && <p role="status" className="mb-4 text-sm text-brand">{notice}</p>}
    {loading ? <p className="text-sm" role="status">Loading saved results...</p> : !result ? <p className="text-sm text-muted">No saved search for this selected ICP yet.</p> : <>
      <p className="mb-4 text-xs text-muted" role="status">{result.source === "live" ? "Live Hunter request" : result.source === "cached" ? "Reused cached result — no new Hunter call" : "Saved result — no Hunter call"}. Retrieved {new Date(result.retrievedAt).toLocaleString()}{result.stale ? " · Expired snapshot" : ""}.</p>
      {result.companies.length === 0 ? <p className="mb-4 text-sm">No matching companies were returned. Review the selected ICP's targets before trying a different search.</p> : <ul className="space-y-3">{result.companies.map(company => <li key={company.domain} className="rounded-md border border-line bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-medium">{company.name ?? company.domain}</h4><a className="text-sm text-brand underline" href={`https://${company.domain}`} target="_blank" rel="noreferrer">{company.domain}</a></div><button className={button} disabled={!!company.prospectId || busy || !!saving} onClick={() => void save(company)}>{company.prospectId ? "Saved" : saving === company.domain ? "Saving..." : "Save company"}</button></div>
        <p className="mt-3 text-xs text-muted">Company suggestion from Hunter. No contact emails have been imported.</p>
        <details className="mt-3 text-xs text-muted"><summary className="cursor-pointer">Source evidence</summary><pre className="mt-2 whitespace-pre-wrap break-words">{JSON.stringify(company.sourceEvidence, null, 2)}</pre></details>
      </li>)}</ul>}
      {result.appliedFilters && <details className="mt-4 text-xs text-muted"><summary className="cursor-pointer">Filters applied by Hunter</summary><pre className="mt-2 whitespace-pre-wrap break-words">{JSON.stringify(result.appliedFilters, null, 2)}</pre></details>}
    </>}
    <button className="mt-4 text-xs text-brand underline disabled:opacity-50" disabled={busy || !!saving} onClick={() => setAttempt(attempt + 1)}>Reload saved results</button>
  </section>;
}

export function SavedCompanies() {
  const [data, setData] = useState<{ companies: SavedCompany[]; nextOffset: number | null } | null>(null);
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    void api<{ companies: SavedCompany[]; nextOffset: number | null }>(`/prospects?limit=20&offset=${offset}`, "GET", undefined, controller.signal)
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [offset, attempt]);
  return <CrmPage title="Saved companies"><p className="mb-6 text-sm text-muted">Companies you reviewed and saved from Hunter search results. <Link className="text-brand underline" to="/business-profiles">Open a business profile to find more</Link>.</p>
    {error ? <div role="alert" className="text-sm text-danger">{error} <button className="underline" onClick={() => setAttempt(attempt + 1)}>Try again</button></div> : !data ? <p role="status">Loading saved companies...</p> : <>
      {data.companies.length === 0 ? <p className="rounded-lg border border-line bg-canvas p-6 text-sm">No companies saved yet. Select an ICP on a business profile, find companies, and review the suggestions.</p> : <ul className="space-y-4">{data.companies.map(company => <li className="rounded-lg border border-line bg-canvas p-5" key={company.id}><h2 className="font-medium"><Link className="text-brand underline" to={`/companies/${company.id}`}>{company.name ?? company.domain}</Link></h2><Link className="mt-2 inline-block text-sm text-brand underline" to={`/companies/${company.id}`}>Review contacts</Link><a className="text-sm text-brand underline" href={`https://${company.domain}`} target="_blank" rel="noreferrer">{company.domain}</a><p className="mt-3 text-xs text-muted">Source: {company.provider} · Reviewed {new Date(company.reviewedAt).toLocaleString()}</p></li>)}</ul>}
      <div className="mt-5 flex items-center gap-4"><button className={button} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</button><span className="text-sm">Page {offset / 20 + 1}</span><button className={button} disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
    </>}
  </CrmPage>;
}
