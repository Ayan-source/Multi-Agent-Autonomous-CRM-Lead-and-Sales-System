import type { RequestHandler } from "express";
import { defaultAuthStore, type AuthStore } from "../services/auth.service.ts";
import { readSessionToken } from "../utils/session-cookie.ts";
import { isAllowedOrigin } from "../validators/origin.validation.ts";

export const checkOrigin: RequestHandler = (request, response, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
  if (!isAllowedOrigin(request.headers.origin)) {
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
