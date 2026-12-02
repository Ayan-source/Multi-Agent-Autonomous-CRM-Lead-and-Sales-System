import { InputError, isUuid, objectBody } from "./crm.validation.ts";
export function draftInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["qualificationId", "requestId", "responseId"].includes(key))) throw new InputError({ body: "Only qualificationId, requestId and optional responseId are accepted." });
  for (const key of ["qualificationId", "requestId"] as const) if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Choose a valid saved record." });
  if(body.responseId!==undefined&&(typeof body.responseId!=="string"||!isUuid(body.responseId)))throw new InputError({responseId:"Choose a saved reply."});
  return { qualificationId: body.qualificationId as string, requestId: body.requestId as string, ...(body.responseId !== undefined ? { responseId: body.responseId as string } : {}) };
}
