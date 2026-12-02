import { InputError } from "./crm.validation.ts";
export const LEAD_FILTERS = ["all", "qualified", "contacted", "replied", "opportunities"] as const;
export type LeadFilter = typeof LEAD_FILTERS[number];
export function leadListFilter(value: unknown): LeadFilter {
  if (value === undefined) return "all";
  if (typeof value !== "string" || !LEAD_FILTERS.includes(value as LeadFilter)) throw new InputError({ filter: "Choose a supported lead filter." });
  return value as LeadFilter;
}
export function workflowListFilter(value: unknown): "all" | "active" {
  if (value === undefined || value === "all") return "all";
  if (value !== "active") throw new InputError({ status: "Choose all or active workflows." });
  return "active";
}
