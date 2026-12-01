import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ThemeSwitch } from "./Theme";

type User = { id: string; email: string };
const AuthContext = createContext<{ user: User | null; loading: boolean; error: boolean; retry: () => Promise<void>; refresh: () => Promise<void>; logout: () => Promise<void> } | null>(null);
export function useAuth() { return useContext(AuthContext)!; }
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  async function refresh() {
    const response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
    if (response.status === 401) { setUser(null); setError(false); return; }
    if (!response.ok) throw new Error("Session check failed.");
    setUser((await response.json()).user);
    setError(false);
  }
  async function restore() {
    setLoading(true); setError(false);
    try { await refresh(); } catch { setError(true); } finally { setLoading(false); }
  }
  useEffect(() => { void restore(); }, []);
  useEffect(() => {
    const expire = () => setUser(null);
    window.addEventListener("session-expired", expire);
    return () => window.removeEventListener("session-expired", expire);
  }, []);
  useEffect(() => {
    const check = () => { void refresh().catch(() => setError(true)); };
    window.addEventListener("focus", check);
    const timer = window.setInterval(check, 60000);
    return () => { window.removeEventListener("focus", check); window.clearInterval(timer); };
  }, []);
  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    if (!response.ok) throw new Error("Could not sign out. Try again.");
    setUser(null);
  }
  return <AuthContext.Provider value={{ user, loading, error, retry: restore, refresh, logout }}>{children}</AuthContext.Provider>;
}
export function Protected({ children }: { children: ReactNode }) {
  const { user, loading, error, retry } = useAuth();
  if (loading) return <p className="p-8" role="status">Checking your session...</p>;
  if (error) return <div className="p-8" role="alert">Unable to connect. <button onClick={() => void retry()} className="underline">Try again</button></div>;
  return user ? children : <Navigate to="/login" replace />;
}
function AuthShell({ children }: { children: ReactNode }) {
  return <main className="auth-shell"><section className="auth-story"><Link className="brand" to="/">SalesGenie</Link><div><p className="eyebrow">YOUR NEXT INTRODUCTION STARTS HERE</p><h2>A clear view.<br />A better next move.</h2><p>Bring your business context. Research the right people. Keep your judgement at every review.</p></div><small>Contact and reply outcomes are simulated.</small></section><div className="auth-form-area"><ThemeSwitch />{children}</div></main>;
}
export function Login() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (user) return <Navigate to="/dashboard" replace />;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (!response.ok) throw new Error((await response.json()).error?.message ?? "Sign-in failed.");
      await refresh(); navigate("/dashboard", { replace: true });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to connect."); }
    finally { setBusy(false); }
  }
  return <AuthShell>
    <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-canvas p-8 shadow-sm">
      <p className="mb-8 text-sm font-medium text-brand">SalesGenie AI</p>
      <h1 className="mb-2 text-2xl font-medium">Welcome back</h1>
      <p className="mb-7 text-sm text-muted">Sign in to your sales workspace.</p>
      {location.state?.registered && <p className="mb-5 text-sm text-brand" role="status">Account created. Sign in to get started.</p>}
      <label className="mb-5 block text-sm">Email<input name="email" type="email" autoComplete="username" required maxLength={254} className="mt-2 block w-full rounded-md border border-line p-3 focus:outline-brand" /></label>
      <label className="mb-5 block text-sm">Password<input name="password" type="password" autoComplete="current-password" required maxLength={128} className="mt-2 block w-full rounded-md border border-line p-3 focus:outline-brand" /></label>
      {error && <p className="mb-4 text-sm text-danger" role="alert">{error}</p>}
      <button disabled={busy} className="w-full rounded-md bg-brand p-3 text-sm font-medium text-on-brand disabled:opacity-60">{busy ? "Signing in..." : "Sign in"}</button>
      <p className="mt-5 text-center text-sm text-muted">New here? <Link to="/register" className="font-medium text-brand underline">Create an account</Link></p>
    </form>
  </AuthShell>;
}
export function Register() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  if (user) return <Navigate to="/dashboard" replace />;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    setError(""); setFields({});
    if (form.get("password") !== form.get("confirmPassword")) { setFields({ confirmPassword: "Passwords must match." }); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/register", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
      const data = await response.json();
      if (!response.ok) { setFields(data.error?.fields ?? {}); throw new Error(data.error?.message ?? "Could not create account."); }
      navigate("/login", { replace: true, state: { registered: true } });
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to connect."); }
    finally { setBusy(false); }
  }
  return <AuthShell>
    <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-canvas p-8 shadow-sm">
      <p className="mb-8 text-sm font-medium text-brand">SalesGenie AI</p><h1 className="mb-2 text-2xl font-medium">Create your account</h1><p className="mb-7 text-sm text-muted">A workspace for your customer profiles and leads.</p>
      {[{ name: "email", label: "Email", type: "email", complete: "username" }, { name: "password", label: "Password", type: "password", complete: "new-password" }, { name: "confirmPassword", label: "Confirm password", type: "password", complete: "new-password" }].map(field => <label key={field.name} className="mb-5 block text-sm">{field.label}<input name={field.name} type={field.type} autoComplete={field.complete} required minLength={field.type === "password" ? 12 : undefined} maxLength={field.type === "password" ? 128 : 254} aria-invalid={!!fields[field.name]} aria-describedby={fields[field.name] ? `${field.name}-error` : undefined} className="mt-2 block w-full rounded-md border border-line p-3 focus:outline-brand" />{fields[field.name] && <span id={`${field.name}-error`} className="mt-1 block text-xs text-danger">{fields[field.name]}</span>}</label>)}
      <p className="mb-5 text-xs text-muted">Use a password of 12-128 characters.</p>{error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
      <button disabled={busy} className="w-full rounded-md bg-brand p-3 text-sm font-medium text-on-brand disabled:opacity-60">{busy ? "Creating account..." : "Create account"}</button>
      <p className="mt-5 text-center text-sm text-muted">Already registered? <Link to="/login" className="font-medium text-brand underline">Sign in</Link></p>
    </form>
  </AuthShell>;
}
export function AccountControl() {
  const { user, logout } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <div className="flex flex-wrap items-center gap-3 text-xs">
    <span>{user?.email}</span>
    <button disabled={busy} className="rounded border border-line px-3 py-2 disabled:opacity-60" onClick={async () => {
      setBusy(true); setError("");
      try { await logout(); } catch { setError("Sign-out failed. Try again."); } finally { setBusy(false); }
    }}>{busy ? "Signing out..." : "Sign out"}</button>
    {error && <span role="alert">{error}</span>}
  </div>;
}
