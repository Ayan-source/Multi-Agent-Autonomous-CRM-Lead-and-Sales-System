import { InputError, leadInput, objectBody } from "./crm.validation.ts";

export function contactLookupRequest(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["limit", "refresh"].includes(key))) throw new InputError({ body: "Only limit and refresh may be supplied. The company determines the domain." });
  const limit = body.limit ?? 10;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 10) throw new InputError({ limit: "Choose between 1 and 10 contacts." });
  if (body.refresh !== undefined && typeof body.refresh !== "boolean") throw new InputError({ refresh: "Use a boolean refresh value." });
  return { limit, refresh: body.refresh === true };
}
export function contactImportInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => key !== "email")) throw new InputError({ body: "Choose only an email from the saved contact results." });
  return leadInput(body).email!;
}
