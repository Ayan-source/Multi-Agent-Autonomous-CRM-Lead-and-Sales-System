import type { RequestHandler } from "express";
export function createLoginLimiter(): RequestHandler {
  const attempts = new Map<string, { count: number; until: number }>();
  return (request, response, next) => {
    const now = Date.now();
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    const key = request.ip ?? "unknown";
    const entry = attempts.get(key) ?? { count: 0, until: now + 15 * 60 * 1000 };
    if (entry.count >= 10 || (!attempts.has(key) && attempts.size >= 10000)) {
      response.set("Retry-After", "900").status(429).json({ error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } });
      return;
    }
    entry.count++;
    attempts.set(key, entry);
    next();
  };
}
