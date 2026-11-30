import type { RequestHandler } from "express";
export const health: RequestHandler = (_request, response) => {
  response.json({ status: "ok" });
};
