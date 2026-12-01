import { InputError, isUuid, objectBody } from "./crm.validation.ts";

export function workflowStartInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["requestId", "profileId", "icpId", "allowExternalResearch", "prepareOutreach"].includes(key))) throw new InputError({ body: "Unsupported workflow field." });
  for (const key of ["requestId", "profileId"] as const) if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Supply a valid ID." });
  if (body.icpId !== undefined && body.icpId !== null && (typeof body.icpId !== "string" || !isUuid(body.icpId))) throw new InputError({ icpId: "Choose a valid selected ICP." });
  if (body.allowExternalResearch !== undefined && typeof body.allowExternalResearch !== "boolean") throw new InputError({ allowExternalResearch: "Use true or false." });
  if (body.prepareOutreach !== undefined && typeof body.prepareOutreach !== "boolean") throw new InputError({ prepareOutreach: "Use true or false." });
  return { requestId: body.requestId as string, profileId: body.profileId as string, icpId: (body.icpId ?? null) as string | null, allowExternalResearch: body.allowExternalResearch === true, prepareOutreach: body.prepareOutreach === true };
}
export function workflowResumeInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["expectedVersion", "reviewId", "draftId", "replyReviewId"].includes(key))) throw new InputError({ body: "Unsupported resume field." });
  if (typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0 || body.expectedVersion >= 30) throw new InputError({ expectedVersion: "Reload the run before resuming." });
  if (body.reviewId !== undefined && (typeof body.reviewId !== "string" || !isUuid(body.reviewId))) throw new InputError({ reviewId: "Choose a saved decision from this run." });
  for (const key of ["draftId", "replyReviewId"] as const) if (body[key] !== undefined && (typeof body[key] !== "string" || !isUuid(body[key]))) throw new InputError({ [key]: "Choose a saved decision from this run." });
  return { expectedVersion: body.expectedVersion, reviewId: body.reviewId as string | undefined, draftId: body.draftId as string | undefined, replyReviewId: body.replyReviewId as string | undefined };
}
