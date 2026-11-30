import { Router } from "express";
import { createAuthController } from "../controllers/auth.controller.ts";
import { checkOrigin, requireSession } from "../middleware/auth.middleware.ts";
import { createLoginLimiter } from "../middleware/login-limit.middleware.ts";
import { defaultAuthStore, type AuthStore } from "../services/auth.service.ts";

export function authRouter(store: AuthStore = defaultAuthStore) {
  const router = Router();
  const controller = createAuthController(store);
  const limiter = createLoginLimiter();
  router.post("/register", checkOrigin, limiter, controller.register);
  router.post("/login", checkOrigin, limiter, controller.login);
  router.get("/me", ...requireSession(store), controller.currentUser);
  router.post("/logout", checkOrigin, controller.logout);
  return router;
}
