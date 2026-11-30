const defaultOrigin = "http://127.0.0.1:5173";

export function isAllowedOrigin(origin: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  const configured = env.APP_ORIGIN;
  if (configured !== undefined) return origin === configured;
  if (origin === defaultOrigin) return true;
  // These are exact local frontend origins, never a wildcard or a host suffix match.
  return env.NODE_ENV !== "production" && origin === "http://localhost:5173";
}
