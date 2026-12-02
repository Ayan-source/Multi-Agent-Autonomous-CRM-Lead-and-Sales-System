import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AuthProvider, Login, Register, Protected } from "./Auth";
import { Leads, NewLead, LeadDetail, NewProfile, SavedProfile, BusinessProfiles } from "./Crm";
import { SavedCompanies } from "./Companies";
import { CompanyDetail } from "./Contacts";
import { Reviews } from "./Reviews";
import { Knowledge } from "./Knowledge";
import { Workflows, WorkflowDetail } from "./Workflows";
import { ReplyReviews } from "./ReplyReviews";
import { DraftReviews } from "./Outreach";
import { Dashboard } from "./Dashboard";
import { ThemeProvider } from "./Theme";
import { Landing } from "./Landing";

function MissingPage() {
  return <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-paper px-6 text-center text-ink"><p className="text-xs font-medium uppercase tracking-widest text-brand">Page not found</p><h1 className="text-3xl font-medium">This page is not available.</h1><Link className="rounded-md bg-brand px-5 py-3 text-sm text-on-brand" to="/">Return to your workspace</Link></main>;
}

export default function App() {
  return (
    <ThemeProvider><BrowserRouter>
      <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/" element={<Landing />} />
        <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
        <Route path="/leads" element={<Protected><Leads /></Protected>} />
        <Route path="/companies" element={<Protected><SavedCompanies /></Protected>} />
        <Route path="/companies/:prospectId" element={<Protected><CompanyDetail /></Protected>} />
        <Route path="/reviews" element={<Protected><Reviews /></Protected>} />
        <Route path="/draft-reviews" element={<Protected><DraftReviews /></Protected>} />
        <Route path="/reply-reviews" element={<Protected><ReplyReviews /></Protected>} />
        <Route path="/workflows" element={<Protected><Workflows /></Protected>} />
        <Route path="/workflows/:runId" element={<Protected><WorkflowDetail /></Protected>} />
        <Route path="/knowledge" element={<Protected><Knowledge /></Protected>} />
        <Route path="/leads/new" element={<Protected><NewLead /></Protected>} />
        <Route path="/leads/:leadId" element={<Protected><LeadDetail /></Protected>} />
        <Route path="/business-profiles/new" element={<Protected><NewProfile /></Protected>} />
        <Route path="/business-profiles" element={<Protected><BusinessProfiles /></Protected>} />
        <Route path="/business-profiles/:profileId" element={<Protected><SavedProfile /></Protected>} />
        <Route path="/business-profiles/:profileId/edit" element={<Protected><NewProfile /></Protected>} />
        <Route path="*" element={<MissingPage />} />
      </Routes>
      </AuthProvider>
    </BrowserRouter></ThemeProvider>
  );
}

