import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "./api/client";
import { CrmPage } from "./components/CrmPage";
import { ToolAllowance, toolExhausted, type ToolBudget } from "./components/HunterAllowance";

type Company = { id: string; domain: string; name: string | null; retrievedAt: string };
type Contact = {
  email: string; contactName: string | null; jobTitle: string | null; confidence: number | null;
  verificationStatus: string | null; verifiedAt: string | null; leadId: string | null;
  sourceEvidence: { emailType: string | null; provenance: string | null; sources: { uri: string; lastSeenOn: string | null }[] };
};
type ContactSearch = { id: string; contacts: Contact[]; source: "live" | "cached" | "saved"; retrievedAt: string; expiresAt: string; stale: boolean; rejectedCount: number };
const button = "rounded-md bg-brand px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const secondary = "rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50";

function ContactPanel({ company }: { company: Company }) {
  const [result, setResult] = useState<ContactSearch | null>(null);
  const [budget, setBudget] = useState<ToolBudget | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [limit, setLimit] = useState(10);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    void Promise.all([
      api<{ search: ContactSearch | null }>(`/prospects/${company.id}/contacts`, "GET", undefined, controller.signal),
      api<{ budget: ToolBudget }>("/contact-searches/budget", "GET", undefined, controller.signal),
    ]).then(([saved, allowance]) => { if (!controller.signal.aborted) { setResult(saved.search); setBudget(allowance.budget); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [company.id, attempt]);
  async function lookup(refresh: boolean) {
    if (!window.confirm(refresh ? "Request fresh contacts from Hunter? This can use Hunter credits and one app lookup attempt." : "Look up contacts? Saved fresh results will be reused; otherwise this can use Hunter credits and one app lookup attempt.")) return;
    setBusy(true); setError("");
    try { setResult((await api<{ search: ContactSearch }>(`/prospects/${company.id}/contacts`, "POST", { limit, refresh })).search); }
    catch (error) { setError(error instanceof Error ? error.message : "Contact lookup failed."); }
    finally {
      try { setBudget((await api<{ budget: ToolBudget }>("/contact-searches/budget")).budget); } catch { /* Keep existing result and main error. */ }
      setBusy(false);
    }
  }
  async function importContact(contact: Contact) {
    if (!result) return;
    setSaving(contact.email); setError("");
    try {
      const { lead } = await api<{ lead: { id: string } }>(`/contact-searches/${result.id}/leads`, "POST", { email: contact.email });
      setResult(current => current ? { ...current, contacts: current.contacts.map(item => item.email === contact.email ? { ...item, leadId: lead.id } : item) } : current);
    } catch (error) { setError(error instanceof Error ? error.message : "Contact import failed."); }
    finally { setSaving(null); }
  }
  return <section className="mt-7" aria-labelledby="contacts-title">
    <h2 id="contacts-title" className="text-lg font-medium">Business contacts</h2>
    <p className="mt-2 text-sm text-muted">Review each contact before adding it to your leads. Nothing is imported automatically. Opening this page only reads saved data.</p>
    <ToolAllowance budget={budget} />
    <div className="my-5 flex flex-wrap items-end gap-3">
      <label className="text-sm">Maximum contacts<select className="ml-3 rounded-md border border-line bg-canvas p-2" value={limit} disabled={busy || !!saving} onChange={event => setLimit(Number(event.target.value))}>{[1, 3, 5, 10].map(value => <option key={value}>{value}</option>)}</select></label>
      <button className={button} disabled={loading || busy || !!saving} onClick={() => void lookup(false)}>{busy ? "Looking up..." : "Find contacts"}</button>
      <button className={secondary} disabled={loading || busy || !!saving || toolExhausted(budget)} onClick={() => void lookup(true)}>Refresh from Hunter</button>
    </div>
    {toolExhausted(budget) && <p className="mb-4 text-sm text-warning">The live contact lookup allowance is exhausted. Saved and cached contacts remain available.</p>}
    {error && <p className="mb-4 rounded-md border border-danger bg-danger-soft p-3 text-sm text-danger" role="alert">{error}</p>}
    {loading ? <p role="status">Loading saved contacts...</p> : !result ? <p className="text-sm text-muted">No contact lookup saved for this company yet.</p> : <>
      <p className="mb-4 text-xs text-muted" role="status">{result.source === "live" ? "Live Hunter lookup" : result.source === "cached" ? "Cached lookup; no new Hunter call" : "Saved lookup; no Hunter call"}. Retrieved {new Date(result.retrievedAt).toLocaleString()}. {result.stale ? "This snapshot has expired." : ""}</p>
      {result.rejectedCount > 0 && <p className="mb-4 text-sm text-warning">{result.rejectedCount} provider record(s) failed validation and were excluded.</p>}
      {result.contacts.length === 0 ? <p className="rounded-lg border border-line bg-canvas p-5 text-sm">No valid contacts returned for this domain. This does not mean the company has no employees.</p> : <ul className="space-y-4">{result.contacts.map(contact => <li key={contact.email} className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap justify-between gap-4"><div className="min-w-0"><h3 className="font-medium">{contact.contactName ?? "Name unavailable"}</h3><p className="mt-1 break-all text-sm">{contact.email}</p><p className="mt-1 text-sm text-muted">{contact.jobTitle ?? "Role unknown"}</p></div>
          {contact.leadId ? <Link to={`/leads/${contact.leadId}`} className="text-sm text-brand underline">Open existing lead</Link> : <button className={button} disabled={busy || !!saving} onClick={() => void importContact(contact)}>{saving === contact.email ? "Importing..." : "Import reviewed contact"}</button>}
        </div>
        <dl className="mt-4 grid gap-3 text-xs text-muted sm:grid-cols-3"><div><dt>Hunter confidence</dt><dd className="mt-1">{contact.confidence === null ? "Unknown" : `${contact.confidence}/100`}</dd></div><div><dt>Address evidence</dt><dd className="mt-1">{contact.sourceEvidence.emailType ?? "Unknown type"} / {contact.sourceEvidence.provenance ?? "Unknown provenance"}</dd></div><div><dt>Historical provider verification</dt><dd className="mt-1">{contact.verificationStatus ?? "Unknown"}{contact.verifiedAt ? ` (${new Date(contact.verifiedAt).toLocaleDateString()})` : ""}</dd></div></dl>
        <details className="mt-4 text-sm"><summary className="cursor-pointer text-muted">Public sources ({contact.sourceEvidence.sources.length})</summary>{contact.sourceEvidence.sources.length ? <ul className="mt-2 space-y-2">{contact.sourceEvidence.sources.map((source, index) => <li className="break-all" key={`${source.uri}-${index}`}><a className="text-brand underline" href={source.uri} target="_blank" rel="noreferrer">{source.uri}</a>{source.lastSeenOn && <span className="ml-2 text-xs text-muted">Last seen {source.lastSeenOn}</span>}</li>)}</ul> : <p className="mt-2 text-xs text-muted">No public source links supplied. Inferred addresses may have no source page.</p>}</details>
      </li>)}</ul>}
    </>}
    <button className="mt-5 text-sm text-brand underline disabled:opacity-50" disabled={busy || !!saving} onClick={() => setAttempt(value => value + 1)}>Reload saved contacts and allowance</button>
  </section>;
}

export function CompanyDetail() {
  const { prospectId } = useParams();
  const [company, setCompany] = useState<Company | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setCompany(null); setError("");
    void api<{ company: Company }>(`/prospects/${prospectId}`, "GET", undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setCompany(data.company); })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [prospectId, attempt]);
  return <CrmPage title={company?.name ?? "Company details"}>
    <Link to="/companies" className="mb-5 inline-block text-sm text-brand underline">Back to saved companies</Link>
    {error ? <p role="alert" className="text-sm text-danger">{error} <button className="underline" onClick={() => setAttempt(value => value + 1)}>Try again</button></p> : !company ? <p role="status">Loading company...</p> : <>
      <div className="rounded-lg border border-line bg-canvas p-5"><h2 className="font-medium">{company.name ?? company.domain}</h2><a href={`https://${company.domain}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-brand underline">{company.domain}</a></div>
      <ContactPanel key={company.id} company={company} />
    </>}
  </CrmPage>;
}
