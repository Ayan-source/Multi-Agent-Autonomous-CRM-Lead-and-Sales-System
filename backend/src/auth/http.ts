import { Router, type Request, type RequestHandler } from "express";
import { getDatabase } from "../database.ts";
import { findUserForLogin } from "./users.ts";
import { hashPassword, verifyPassword } from "./passwords.ts";
import { createSession, deleteSession, findSessionUser } from "./sessions.ts";

type User = { id: string; email: string };
export interface AuthStore {
  findUser(email: string): Promise<(User & { passwordHash: string }) | null>;
  create(userId: string): Promise<{ token: string; expiresAt: Date }>;
  lookup(token: unknown): Promise<User | null>;
  remove(token: unknown): Promise<boolean>;
}
const defaultStore: AuthStore = {
  findUser: (email) => findUserForLogin(getDatabase(), email),
  create: (id) => createSession(getDatabase(), id),
  lookup: (token) => findSessionUser(getDatabase(), token),
  remove: (token) => deleteSession(getDatabase(), token),
};
const cookieName = "salesgenie_session";
function readToken(request: Request): string | undefined {
  const cookies = (request.headers.cookie ?? "").split(";");
  const matches = cookies.map((part) => part.trim()).filter((part) => part.startsWith(`${cookieName}=`));
  if (matches.length !== 1) return undefined;
  const token = matches[0].slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
}
function fail(response: Parameters<RequestHandler>[1], status: number, code: string, message: string) {
  response.status(status).json({ error: { code, message } });
}
const checkOrigin: RequestHandler = (request, response, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
  const allowed = process.env.APP_ORIGIN ?? "http://127.0.0.1:5173";
  // Browser writes must carry the configured frontend origin; CLI callers can set it explicitly.
  if (request.headers.origin !== allowed) return fail(response, 403, "INVALID_ORIGIN", "Request origin is not allowed.");
  next();
};
export function requireSession(store: AuthStore = defaultStore): RequestHandler[] {
  return [async (request, response, next) => {
    const token = readToken(request);
    const user = token ? await store.lookup(token) : null;
    if (!user) return fail(response, 401, "UNAUTHORIZED", "Please sign in.");
    response.locals.user = user;
    next();
  }, checkOrigin];
}

export function authRouter(store: AuthStore = defaultStore) {
  const router = Router();
  const attempts = new Map<string, { count: number; until: number }>();
  let dummyHash: Promise<string> | undefined;
  let pendingHashes = 0;
  router.post("/login", checkOrigin, async (request, response) => {
    const now = Date.now();
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    const key = request.ip ?? "unknown";
    const entry = attempts.get(key) ?? { count: 0, until: now + 15 * 60 * 1000 };
    if (entry.count >= 10 || pendingHashes >= 2 || (!attempts.has(key) && attempts.size >= 10000)) {
      response.set("Retry-After", "900");
      return fail(response, 429, "RATE_LIMITED", "Too many attempts. Try again later.");
    }
    entry.count++;
    attempts.set(key, entry);
    const { email, password } = request.body ?? {};
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string" || password.length === 0 || password.length > 128) {
      return fail(response, 400, "INVALID_INPUT", "Enter a valid email and password.");
    }
    pendingHashes++;
    try {
      const user = await store.findUser(email);
      if (!user) dummyHash ??= hashPassword("Dummy password for timing only");
      const valid = await verifyPassword(password, user?.passwordHash ?? await dummyHash!);
      if (!user || !valid) return fail(response, 401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
      const previous = readToken(request);
      if (previous) await store.remove(previous);
      const session = await store.create(user.id);
      response.cookie(cookieName, session.token, { ...cookieOptions(), expires: session.expiresAt });
      response.set("Cache-Control", "no-store").json({ user: { id: user.id, email: user.email } });
    } finally { pendingHashes--; }
  });
  router.get("/me", ...requireSession(store), (_request, response) => {
    response.set("Cache-Control", "no-store").json({ user: response.locals.user });
  });
  router.post("/logout", checkOrigin, async (request, response) => {
    const token = readToken(request);
    if (token) await store.remove(token);
    response.clearCookie(cookieName, cookieOptions());
    response.set("Cache-Control", "no-store").status(204).end();
  });
  return router;
}
