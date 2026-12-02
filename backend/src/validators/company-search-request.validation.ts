import { InputError, isUuid, objectBody } from "./crm.validation.ts";
import { MAX_SEARCH_COMPANIES } from "./company-search.validation.ts";
export { MAX_SEARCH_COMPANIES };
export function companySearchRequest(value: unknown) {
  const body = objectBody(value);
  const errors: Record<string, string> = {};
  for (const key of Object.keys(body)) if (!["profileId", "limit", "refresh"].includes(key)) errors[key] = "Unsupported search field.";
  if (typeof body.profileId !== "string" || !isUuid(body.profileId)) errors.profileId = "Choose a valid business profile.";
  const limit = body.limit ?? MAX_SEARCH_COMPANIES;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_COMPANIES) errors.limit = "Choose between 1 and 100 companies.";
  if (body.refresh !== undefined && typeof body.refresh !== "boolean") errors.refresh = "Use a boolean refresh value.";
  if (Object.keys(errors).length) throw new InputError(errors);
  return { profileId: body.profileId as string, limit: limit as number, refresh: body.refresh === true };
}
export function reviewedCompanyInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => key !== "domain") || typeof body.domain !== "string" || body.domain.length > 253 || !body.domain.trim()) throw new InputError({ domain: "Choose a company from these search results." });
  return body.domain.trim().toLowerCase();
}
