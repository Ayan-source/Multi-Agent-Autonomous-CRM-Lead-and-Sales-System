import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createReviewsController } from "../controllers/reviews.controller.ts";
export function reviewsRouter(database?: () => PrismaClient) {
  const router = Router(); const controller = createReviewsController(database);
  router.get("/review-items", controller.list);
  router.patch("/review-items/:reviewId", controller.decide);
  return router;
}
