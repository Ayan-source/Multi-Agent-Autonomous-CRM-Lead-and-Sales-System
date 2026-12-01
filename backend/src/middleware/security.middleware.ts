import type { RequestHandler } from "express";

/** The API returns private JSON; proxies and browsers must not cache it. */
export const apiSecurityHeaders: RequestHandler = (_request,response,next) => {
  response.set({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"same-origin"});
  next();
};
