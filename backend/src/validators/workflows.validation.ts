import { InputError, isUuid, objectBody } from "./crm.validation.ts";

export function workflowStartInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["requestId", "profileId", "icpId", "allowExternalResearch", "prepareOutreach", "autonomous", "targetLeadCount", "includeHunterContact", "contactCompanyLimit"].includes(key))) throw new InputError({ body: "Unsupported workflow field." });
  for (const key of ["requestId", "profileId"] as const) if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Supply a valid ID." });
  if (body.icpId !== undefined && body.icpId !== null && (typeof body.icpId !== "string" || !isUuid(body.icpId))) throw new InputError({ icpId: "Choose a valid selected ICP." });
  if (body.allowExternalResearch !== undefined && typeof body.allowExternalResearch !== "boolean") throw new InputError({ allowExternalResearch: "Use true or false." });
  if (body.prepareOutreach !== undefined && typeof body.prepareOutreach !== "boolean") throw new InputError({ prepareOutreach: "Use true or false." });
  if (body.autonomous !== undefined && typeof body.autonomous !== "boolean") throw new InputError({ autonomous: "Use true or false." });
  const targetLeadCount = body.targetLeadCount ?? 3;
  const contactCompanyLimit = body.contactCompanyLimit === undefined ? 1 : body.contactCompanyLimit;
  if (typeof contactCompanyLimit !== "number" || !Number.isInteger(contactCompanyLimit) || contactCompanyLimit < 1 || contactCompanyLimit > 5) throw new InputError({ contactCompanyLimit: "Choose 1 to 5 company contact lookups." });
  if (typeof targetLeadCount !== "number" || !Number.isInteger(targetLeadCount) || targetLeadCount < 1 || targetLeadCount > 3) throw new InputError({ targetLeadCount: "Choose 1 to 3 leads per campaign." });
  if(body.includeHunterContact!==undefined&&typeof body.includeHunterContact!=="boolean")throw new InputError({includeHunterContact:"Use true or false."});
  if(body.includeHunterContact===true&&(body.autonomous!==true||body.allowExternalResearch!==true))throw new InputError({includeHunterContact:"Combining saved leads and Hunter requires an automatic campaign with research enabled."});
  return { requestId: body.requestId as string, profileId: body.profileId as string, icpId: (body.icpId ?? null) as string | null, allowExternalResearch: body.allowExternalResearch === true, prepareOutreach: body.prepareOutreach === true, autonomous: body.autonomous === true, targetLeadCount,includeHunterContact:body.includeHunterContact===true,contactCompanyLimit };
}
export function workflowResumeInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["expectedVersion", "reviewId", "draftId", "replyReviewId"].includes(key))) throw new InputError({ body: "Unsupported resume field." });
  if (typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0 || body.expectedVersion >= 30) throw new InputError({ expectedVersion: "Reload the run before resuming." });
  if (body.reviewId !== undefined && (typeof body.reviewId !== "string" || !isUuid(body.reviewId))) throw new InputError({ reviewId: "Choose a saved decision from this run." });
  for (const key of ["draftId", "replyReviewId"] as const) if (body[key] !== undefined && (typeof body[key] !== "string" || !isUuid(body[key]))) throw new InputError({ [key]: "Choose a saved decision from this run." });
  return { expectedVersion: body.expectedVersion, reviewId: body.reviewId as string | undefined, draftId: body.draftId as string | undefined, replyReviewId: body.replyReviewId as string | undefined };
}
