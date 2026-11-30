import { InputError, objectBody } from "./crm.validation.ts";
import { normalizeUserEmail } from "../services/users.service.ts";
export function registrationInput(value: unknown) {
  const body = objectBody(value);
  const errors: Record<string, string> = {};
  for (const key of Object.keys(body)) if (key !== "email" && key !== "password") errors[key] = "Unknown registration field.";
  let email = "";
  try { email = normalizeUserEmail(body.email as string); } catch { errors.email = "Enter a valid email."; }
  if (typeof body.password !== "string" || body.password.length < 12 || body.password.length > 128) errors.password = "Use a password of 12-128 characters.";
  if (Object.keys(errors).length) throw new InputError(errors);
  return { email, password: body.password as string };
}
