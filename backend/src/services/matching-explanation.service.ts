import { getDatabase } from "../database.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { loadLeadEvaluation } from "./lead-evaluation.service.ts";
import { explainMatching } from "./ai/matching-explanation.ts";
import type { TextModel } from "./ai/model.ts";
import { GenerationBusyError } from "./icp.service.ts";

export function createMatchingExplanationService(database: () => SearchDatabase = getDatabase, model?: TextModel) {
  const pending = new Set<string>();
  return {
    async explain(ownerId: string, leadId: string, icpId: string) {
      const evaluation = await loadLeadEvaluation(database(), ownerId, leadId, icpId);
      const key = `${ownerId}:${leadId}`;
      if (pending.has(key) || pending.size >= 2) throw new GenerationBusyError();
      pending.add(key);
      try {
        const explanation = await explainMatching(evaluation, model);
        return { scoring: evaluation.scoring, matching: evaluation.matching, explanation,
          note: "The model can prioritize existing factor references only. All displayed facts and warnings are rendered by backend code; the numeric rule score is authoritative.",
        };
      } finally { pending.delete(key); }
    },
  };
}
