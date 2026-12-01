import { getDatabase } from "../database.ts";
import { InputError, isUuid } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { inTransaction } from "./hunter-budget.service.ts";
import { loadLeadEvaluation } from "./lead-evaluation.service.ts";
import { lockEvaluation, qualificationInclude, qualificationView } from "./qualifications.service.ts";

export class ReviewConflictError extends Error {}
export function createReviewsService(database: () => SearchDatabase = getDatabase) {
  return {
    async list(ownerId: string, take: number, skip: number, status: string) {
      const rows = await database().reviewItem.findMany({ where: { ownerId, ...(status === "all" ? {} : { status }) }, take: take + 1, skip,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: { qualification: { include: qualificationInclude } },
      });
      return { reviews: await Promise.all(rows.slice(0, take).map(async row => ({ ...row, qualification: await qualificationView(database(), ownerId, row.qualification) }))), nextOffset: rows.length > take ? skip + take : null };
    },
    async decide(ownerId: string, reviewId: string, decision: "approved" | "rejected", reason: string) {
      const review = isUuid(reviewId) ? await database().reviewItem.findFirst({ where: { id: reviewId, ownerId }, include: { qualification: true } }) : null;
      if (!review) throw new CompanySearchNotFoundError("Review item not found.");
      await inTransaction(database(), async tx => {
        if (decision === "approved") {
          const evaluation = await loadLeadEvaluation(tx, ownerId, review.qualification.leadId, review.qualification.icpId).catch(error => {
            if (error instanceof InputError || error instanceof CompanySearchNotFoundError) throw new ReviewConflictError("This qualification no longer has valid current inputs. Qualify against a current ICP before approval.");
            throw error;
          });
          if (evaluation.fingerprint !== review.qualification.fingerprint) throw new ReviewConflictError("This qualification is stale. Qualify the lead again before approval.");
          await lockEvaluation(tx, evaluation);
        }
        const changed = await tx.reviewItem.updateMany({ where: { id: reviewId, ownerId, status: "pending" }, data: { status: decision, reason, decidedById: ownerId, decidedAt: new Date() } });
        if (!changed.count) {
          const current = await tx.reviewItem.findFirst({ where: { id: reviewId, ownerId } });
          if (!current || current.status !== decision || current.reason !== reason) throw new ReviewConflictError("This review already has a different saved decision. Reload the queue.");
        }
      });
      const row = await database().reviewItem.findFirstOrThrow({ where: { id: reviewId, ownerId }, include: { qualification: { include: qualificationInclude } } });
      return { ...row, qualification: await qualificationView(database(), ownerId, row.qualification) };
    },
  };
}
