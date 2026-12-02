import { InputError, objectBody } from "./crm.validation.ts";
export const MAX_SEARCH_COMPANIES = 100;

export const HUNTER_HEADCOUNTS = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001-10000", "10001+"] as const;
export interface CompanySearchCriteria {
  query?: string;
  industries?: string[];
  countries?: string[];
  headcounts?: string[];
}
export function companySearchInput(value: unknown, limit: number): CompanySearchCriteria {
  const body = objectBody(value);
  const fields: Record<string, string> = {};
  const result: CompanySearchCriteria = {};
  const allowed = ["query", "industries", "countries", "headcounts"];
  for (const key of Object.keys(body)) if (!allowed.includes(key)) fields[key] = "Unsupported search field.";
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_COMPANIES) fields.limit = "Choose a limit from 1 to 100.";
  if (body.query !== undefined) {
    if (typeof body.query !== "string" || !body.query.trim() || body.query.length > 1000) fields.query = "Enter a search query up to 1000 characters.";
    else result.query = body.query.trim();
  }
  for (const key of ["industries", "countries", "headcounts"] as const) {
    const raw = body[key];
    if (raw === undefined) continue;
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > 10 || raw.some(item => typeof item !== "string" || !item.trim() || item.length > 100)) {
      fields[key] = "Supply 1-10 nonempty search values."; continue;
    }
    const items = [...new Set((raw as string[]).map(item => item.trim()))];
    if (key === "countries" && items.some(item => !/^[A-Z]{2}$/.test(item))) fields.countries = "Use uppercase two-letter country codes, such as PK.";
    if (key === "headcounts" && items.some(item => !HUNTER_HEADCOUNTS.includes(item as typeof HUNTER_HEADCOUNTS[number]))) fields.headcounts = "Use supported company-size ranges.";
    result[key] = items;
  }
  if (!Object.keys(result).length) fields.query = "Supply a query or at least one filter.";
  if (Object.keys(fields).length) throw new InputError(fields);
  return result;
}
