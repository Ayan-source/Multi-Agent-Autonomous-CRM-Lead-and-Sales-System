import type { RequestHandler } from "express";
import { createAuthService, LoginBusyError, type AuthStore } from "../services/auth.service.ts";
import { readSessionToken, sessionCookieName, sessionCookieOptions } from "../utils/session-cookie.ts";
import { registrationInput } from "../validators/auth.validation.ts";

export function createAuthController(store: AuthStore) {
  const service = createAuthService(store);
  const register: RequestHandler = async (request, response) => {
    const input = registrationInput(request.body);
    try {
      const user = await service.register(input.email, input.password);
      response.set("Cache-Control", "no-store").status(201).json({ user });
    } catch (error) {
      if (error instanceof LoginBusyError) {
        response.set("Retry-After", "900").status(429).json({ error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } });
      } else if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        response.status(409).json({ error: { code: "ACCOUNT_EXISTS", message: "An account with this email already exists. Sign in instead.", fields: { email: "Email is already registered." } } });
      } else throw error;
    }
  };
  const login: RequestHandler = async (request, response) => {
    const { email, password } = request.body ?? {};
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string" || password.length === 0 || password.length > 128) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Enter a valid email and password." } });
      return;
    }
    let result;
    try { result = await service.login(email, password, readSessionToken(request)); }
    catch (error) {
      if (!(error instanceof LoginBusyError)) throw error;
      response.set("Retry-After", "900").status(429).json({ error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } });
      return;
    }
    if (!result) {
      response.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
      return;
    }
    response.cookie(sessionCookieName, result.session.token, { ...sessionCookieOptions(), expires: result.session.expiresAt });
    response.set("Cache-Control", "no-store").json({ user: result.user });
  };
  const currentUser: RequestHandler = (_request, response) => {
    response.set("Cache-Control", "no-store").json({ user: response.locals.user });
  };
  const logout: RequestHandler = async (request, response) => {
    const token = readSessionToken(request);
    if (token) await service.logout(token);
    response.clearCookie(sessionCookieName, sessionCookieOptions());
    response.set("Cache-Control", "no-store").status(204).end();
  };
  return { register, login, currentUser, logout };
}
