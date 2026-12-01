import { InputError, objectBody } from "./crm.validation.ts";

export function emailVerificationRequest(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => key !== "refresh")) throw new InputError({ body: "Only refresh may be supplied. The saved lead determines the email." });
  if (body.refresh !== undefined && typeof body.refresh !== "boolean") throw new InputError({ refresh: "Use a boolean refresh value." });
  return { refresh: body.refresh === true };
}
