import { InputError, pagination } from "./crm.validation.ts";

export function candidateQuery(query: Record<string, unknown>) {
  if (Object.keys(query).some(key => !["limit", "offset"].includes(key))) throw new InputError({ query: "Only limit and offset may be supplied. Ownership and ICP facts come from the server." });
  return pagination(query);
}
