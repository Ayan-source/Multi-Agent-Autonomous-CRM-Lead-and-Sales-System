import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AccountControl } from "../Auth";

export function CrmPage({ title, children }: { title: string; children: ReactNode }) {
  return <div className="min-h-screen bg-[#f5f5f1] text-[#172c2a]">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 bg-[#fffefa] px-6 py-4"><Link to="/" className="font-semibold text-teal-800">SalesGenie AI</Link><AccountControl /></header>
    <div className="mx-auto max-w-5xl px-6 py-8"><nav className="mb-8 flex flex-wrap gap-5 text-sm"><Link to="/">Overview</Link><Link to="/leads">Leads</Link><Link to="/companies">Saved companies</Link><Link to="/business-profiles">Business profiles</Link></nav>
      <h1 className="mb-6 text-3xl font-medium tracking-tight">{title}</h1>{children}
    </div></div>;
}
