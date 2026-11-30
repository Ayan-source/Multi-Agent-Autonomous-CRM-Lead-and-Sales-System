import type { RequestHandler } from "express";
import { defaultAuthStore, type AuthStore } from "../services/auth.service.ts";
import { readSessionToken } from "../utils/session-cookie.ts";

export const checkOrigin: RequestHandler = (request, response, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
  const allowed = process.env.APP_ORIGIN ?? "http://127.0.0.1:5173";
  if (request.headers.origin !== allowed) {
    response.status(403).json({ error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } });
    return;
  }
  next();
};
export function requireSession(store: AuthStore = defaultAuthStore): RequestHandler[] {
  return [async (request, response, next) => {
    const token = readSessionToken(request);
    const user = token ? await store.findSessionUser(token) : null;
    if (!user) {
      response.status(401).json({ error: { code: "UNAUTHORIZED", message: "Please sign in." } });
      return;
    }
    response.locals.user = user;
    next();
  }, checkOrigin];
}
