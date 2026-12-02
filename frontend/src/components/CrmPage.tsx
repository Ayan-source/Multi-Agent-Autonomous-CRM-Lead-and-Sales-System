import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { AccountControl } from "../Auth";
import { ThemeSwitch } from "../Theme";

export function CrmPage({ title, children }: { title: string; children: ReactNode }) {
  return <div className="workspace"><a className="skip-link" href="#workspace-main">Skip to content</a>
    <aside className="workspace-sidebar"><Link to="/" className="brand">SalesGenie</Link><p className="eyebrow">YOUR WORKSPACE</p><nav aria-label="Workspace">{[["/dashboard", "Overview"], ["/business-profiles", "Business profiles"], ["/companies", "Saved companies"], ["/leads", "People & leads"], ["/workflows", "Campaigns"], ["/knowledge", "Product knowledge"], ["/reviews", "Fit reviews"], ["/draft-reviews", "Draft reviews"], ["/reply-reviews", "Reply reviews"]].map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}</nav><p className="sidebar-note">Evidence before outreach.<br />You decide the next move.</p></aside>
    <div className="workspace-body"><header className="workspace-topbar"><span className="workspace-breadcrumb">Workspace / {title}</span><ThemeSwitch /><AccountControl /></header><main id="workspace-main" className="workspace-content"><p className="eyebrow">SALESGENIE / YOUR WORKSPACE</p><h1 className="mb-8 mt-3 text-4xl font-medium tracking-tight">{title}</h1>{children}<footer className="workspace-foot">Contact and reply outcomes are simulated. No real messages are sent.</footer></main></div></div>;
}
