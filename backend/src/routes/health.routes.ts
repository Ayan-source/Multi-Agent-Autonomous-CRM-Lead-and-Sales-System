import { Router } from "express";
import { health } from "../controllers/health.controller.ts";
export function healthRouter() {
  const router = Router();
  router.get("/health", health);
  return router;
}
