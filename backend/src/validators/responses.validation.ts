import { InputError, isUuid, objectBody } from "./crm.validation.ts";
import { reviewDecisionInput } from "./qualifications.validation.ts";
import { REPLY_CLASSES, type ReplyClassification } from "../services/ai/reply-classification.ts";
export function responseInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["requestId", "activityId", "text"].includes(key))) throw new InputError({ body: "Only requestId, activityId and reply text are accepted." });
  for (const key of ["requestId", "activityId"] as const) if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Choose a saved simulated contact." });
  if (typeof body.text !== "string" || !body.text.trim() || body.text.length > 4000 || /[\u0000\uD800-\uDFFF]/u.test(body.text)) throw new InputError({ text: "Enter 1-4000 valid text characters." });
  return { requestId: body.requestId as string, activityId: body.activityId as string, text: body.text.trim() };
}
export function followUpPreparationInput(value: unknown) {
  const body = objectBody(value ?? {});
  if (Object.keys(body).some(key => key !== "retryDraftId") || (body.retryDraftId !== undefined && (typeof body.retryDraftId !== "string" || !isUuid(body.retryDraftId)))) throw new InputError({ body: "Use the saved reply and an optional saved draft to retry." });
  return { retryDraftId: body.retryDraftId as string | undefined };
}
export function followUpDecisionInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["decision", "reason", "classification"].includes(key))) throw new InputError({ body: "Unsupported review fields." });
  const { decision, reason } = reviewDecisionInput({ decision: body.decision, reason: body.reason });
  if (body.classification !== undefined && (!REPLY_CLASSES.includes(body.classification as ReplyClassification) || body.classification === "review_needed")) throw new InputError({ classification: "Choose a resolved reply intent." });
  return { decision, reason, classification: body.classification as Exclude<ReplyClassification, "review_needed"> | undefined };
}
