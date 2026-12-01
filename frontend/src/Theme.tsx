import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Mode = "light" | "dark";
const ThemeContext = createContext<{ mode: Mode; setMode: (mode: Mode) => void }>({ mode: "light", setMode: () => {} });
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(() => {
    try { const saved = localStorage.getItem("salesgenie-theme"); if (saved === "dark" || saved === "light") return saved; } catch { /* Storage may be unavailable. */ }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.style.colorScheme = mode;
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem("salesgenie-theme", mode); } catch { /* Theme still works in memory. */ }
  }, [mode]);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === "salesgenie-theme" && (event.newValue === "light" || event.newValue === "dark")) setMode(event.newValue); };
    window.addEventListener("storage", sync); return () => window.removeEventListener("storage", sync);
  }, []);
  return <ThemeContext.Provider value={{ mode, setMode }}>{children}</ThemeContext.Provider>;
}
export function ThemeSwitch() {
  const { mode, setMode } = useContext(ThemeContext);
  return <div className="theme-switch" role="group" aria-label="Appearance">{(["light", "dark"] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>{value === "light" ? "Light" : "Dark"}</button>)}</div>;
}
