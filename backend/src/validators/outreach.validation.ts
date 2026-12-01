import { InputError, isUuid, objectBody } from "./crm.validation.ts";
export function draftInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["qualificationId", "requestId"].includes(key))) throw new InputError({ body: "Only qualificationId and requestId are accepted." });
  for (const key of ["qualificationId", "requestId"] as const) if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Choose a valid saved record." });
  return { qualificationId: body.qualificationId as string, requestId: body.requestId as string };
}
