import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";

type Suggestion = { domain: string; name: string | null; prospectId: string | null; sourceEvidence: { endpoint: string; domain: string; organization: string | null } };
type Search = { id: string; companies: Suggestion[]; source: "live" | "cached" | "saved"; retrievedAt: string; expiresAt: string | null; stale: boolean; appliedFilters: Record<string, unknown> | null };
type Budget = { limits: { monthly: number; daily: number; userDaily: number }; monthlyUsed: number; dailyUsed: number; userDailyUsed: number };
type SavedCompany = { id: string; domain: string; name: string | null; reviewedAt: string; retrievedAt: string; provider: string };
const button = "rounded-md bg-teal-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700";
const secondary = "rounded-md border border-stone-300 px-4 py-2 text-sm disabled:opacity-50";

export function CompanySearchPanel({ profileId }: { profileId: string }) {
  const [result, setResult] = useState<Search | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [limit, setLimit] = useState(3);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setResult(null); setError("");
    void Promise.all([
      api<{ search: Search | null }>(`/company-searches?profileId=${profileId}`, "GET", undefined, controller.signal),
      api<{ budget: Budget }>("/company-searches/budget", "GET", undefined, controller.signal),
    ]).then(([saved, allowance]) => { if (!controller.signal.aborted) { setResult(saved.search); setBudget(allowance.budget); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [profileId, attempt]);
  async function find(refresh: boolean) {
    if (refresh && !window.confirm("Request fresh results from Hunter? This uses one live search attempt from the shared application allowance.")) return;
    setBusy(true); setError("");
    try {
      const data = await api<{ search: Search }>("/company-searches", "POST", { profileId, limit, refresh });
      setResult(data.search);
    } catch (error) { setError(error instanceof Error ? error.message : "Company search failed."); }
    finally {
      try { setBudget((await api<{ budget: Budget }>("/company-searches/budget")).budget); } catch { /* Main request shows the relevant error. */ }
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
  const exhausted = budget && (budget.monthlyUsed >= budget.limits.monthly || budget.dailyUsed >= budget.limits.daily || budget.userDailyUsed >= budget.limits.userDaily);
  return <section className="my-7 rounded-lg border border-teal-900/15 bg-[#f5f8f3] p-5" aria-labelledby="company-search-title">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 id="company-search-title" className="font-medium">Find companies for the selected ICP</h3><Link to="/companies" className="text-sm text-teal-800 underline">Saved companies</Link></div>
    <p className="mb-4 text-sm text-stone-600">Recent results are reused when available. Opening this page never starts a Hunter search. Review each company before saving it.</p>
    {budget && <p className="mb-4 text-xs text-stone-600">App monthly attempts: {budget.monthlyUsed}/{budget.limits.monthly} · App today: {budget.dailyUsed}/{budget.limits.daily} · Your attempts today: {budget.userDailyUsed}/{budget.limits.userDaily}. These are app limits, not Hunter's remaining balance.</p>}
    <div className="mb-4 flex flex-wrap items-end gap-3"><label className="text-sm">Maximum companies<select value={limit} onChange={event => setLimit(Number(event.target.value))} disabled={busy} className="ml-3 rounded-md border border-stone-300 bg-white p-2">{[1, 2, 3].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <button className={button} disabled={loading || busy || !!saving} onClick={() => void find(false)}>{busy ? "Searching..." : "Find companies"}</button>
      <button className={secondary} disabled={loading || busy || !!saving || !!exhausted} onClick={() => void find(true)}>Refresh from Hunter</button>
    </div>
    {exhausted && <p className="mb-4 text-sm text-amber-900">The live search allowance is exhausted. You can still use saved and cached results.</p>}
    {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900" role="alert">{error}</p>}
    {loading ? <p className="text-sm" role="status">Loading saved results...</p> : !result ? <p className="text-sm text-stone-600">No saved search for this selected ICP yet.</p> : <>
      <p className="mb-4 text-xs text-stone-600" role="status">{result.source === "live" ? "Live Hunter request" : result.source === "cached" ? "Reused cached result — no new Hunter call" : "Saved result — no Hunter call"}. Retrieved {new Date(result.retrievedAt).toLocaleString()}{result.stale ? " · Expired snapshot" : ""}.</p>
      {result.companies.length === 0 ? <p className="mb-4 text-sm">No matching companies were returned. Review the selected ICP's targets before trying a different search.</p> : <ul className="space-y-3">{result.companies.map(company => <li key={company.domain} className="rounded-md border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-medium">{company.name ?? company.domain}</h4><a className="text-sm text-teal-800 underline" href={`https://${company.domain}`} target="_blank" rel="noreferrer">{company.domain}</a></div><button className={button} disabled={!!company.prospectId || busy || !!saving} onClick={() => void save(company)}>{company.prospectId ? "Saved" : saving === company.domain ? "Saving..." : "Save company"}</button></div>
        <p className="mt-3 text-xs text-stone-500">Company suggestion from Hunter. No contact emails have been imported.</p>
        <details className="mt-3 text-xs text-stone-600"><summary className="cursor-pointer">Source evidence</summary><pre className="mt-2 whitespace-pre-wrap break-words">{JSON.stringify(company.sourceEvidence, null, 2)}</pre></details>
      </li>)}</ul>}
      {result.appliedFilters && <details className="mt-4 text-xs text-stone-600"><summary className="cursor-pointer">Filters applied by Hunter</summary><pre className="mt-2 whitespace-pre-wrap break-words">{JSON.stringify(result.appliedFilters, null, 2)}</pre></details>}
    </>}
    <button className="mt-4 text-xs text-teal-800 underline disabled:opacity-50" disabled={busy || !!saving} onClick={() => setAttempt(attempt + 1)}>Reload saved results and allowance</button>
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
  return <CrmPage title="Saved companies"><p className="mb-6 text-sm text-stone-600">Companies you reviewed and saved from Hunter search results. <Link className="text-teal-800 underline" to="/business-profiles">Open a business profile to find more</Link>.</p>
    {error ? <div role="alert" className="text-sm text-red-900">{error} <button className="underline" onClick={() => setAttempt(attempt + 1)}>Try again</button></div> : !data ? <p role="status">Loading saved companies...</p> : <>
      {data.companies.length === 0 ? <p className="rounded-lg border border-stone-200 bg-white p-6 text-sm">No companies saved yet. Select an ICP on a business profile, find companies, and review the suggestions.</p> : <ul className="space-y-4">{data.companies.map(company => <li className="rounded-lg border border-stone-200 bg-white p-5" key={company.id}><h2 className="font-medium">{company.name ?? company.domain}</h2><a className="text-sm text-teal-800 underline" href={`https://${company.domain}`} target="_blank" rel="noreferrer">{company.domain}</a><p className="mt-3 text-xs text-stone-500">Source: {company.provider} · Reviewed {new Date(company.reviewedAt).toLocaleString()}</p></li>)}</ul>}
      <div className="mt-5 flex items-center gap-4"><button className={button} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</button><span className="text-sm">Page {offset / 20 + 1}</span><button className={button} disabled={data.nextOffset === null} onClick={() => setOffset(data.nextOffset!)}>Next</button></div>
    </>}
  </CrmPage>;
}
