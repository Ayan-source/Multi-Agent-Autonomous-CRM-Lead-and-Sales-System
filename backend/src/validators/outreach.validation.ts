import { InputError, isUuid, objectBody } from "./crm.validation.ts";
export function draftInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["qualificationId", "requestId", "responseId"].includes(key))) throw new InputError({ body: "Only qualificationId, requestId and optional responseId are accepted." });
  for (const key of ["qualificationId", "requestId"] as const) if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Choose a valid saved record." });
  if(body.responseId!==undefined&&(typeof body.responseId!=="string"||!isUuid(body.responseId)))throw new InputError({responseId:"Choose a saved reply."});
  return { qualificationId: body.qualificationId as string, requestId: body.requestId as string, ...(body.responseId !== undefined ? { responseId: body.responseId as string } : {}) };
}
export function manualReplyInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).sort().join() !== "body,reason") throw new InputError({ body: "Only your reply text and handoff reason are accepted." });
  if (typeof body.body !== "string" || !body.body.trim() || body.body.length > 4000 || /[\u0000\uD800-\uDFFF]/u.test(body.body)) throw new InputError({ body: "Write a reply of 1-4000 valid characters." });
  if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 1000) throw new InputError({ reason: "Explain the human correction in 1-1000 characters." });
  return { body: body.body.trim(), reason: body.reason.trim() };
}
