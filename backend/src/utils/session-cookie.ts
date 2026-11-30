import type { Request } from "express";
export const sessionCookieName = "salesgenie_session";
export function readSessionToken(request: Request): string | undefined {
  const matches = (request.headers.cookie ?? "").split(";").map(part => part.trim())
    .filter(part => part.startsWith(`${sessionCookieName}=`));
  if (matches.length !== 1) return undefined;
  const token = matches[0].slice(sessionCookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
export function sessionCookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
}
