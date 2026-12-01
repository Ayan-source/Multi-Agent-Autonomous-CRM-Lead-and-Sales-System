import type { IcpContent } from "./ai/icp.ts";

export const SCORE_VERSION = "rules-v2";
export const SCORE_WEIGHTS = { industry: 35, country: 25, companySize: 20, jobTitle: 20 } as const;
export const SCORE_THRESHOLDS = { high: 75, medium: 40, borderlineMargin: 5 } as const;
export type LeadFacts = { industry?: string | null; country?: string | null; companySize?: string | null; jobTitle?: string | null };
type FactorStatus = "matched" | "mismatched" | "unknown";
function normalized(text: string) { return text.trim().replace(/\s+/g, " ").toLowerCase(); }
function sizeRange(text: string): [number, number] | null {
  const value = normalized(text).replace(/\s+employees?$/, "");
  const parts = /^(\d{1,9})(?:\s*[-\u2013\u2014]\s*(\d{1,9})|(\+))?$/.exec(value);
  if (!parts) return null;
  const minimum = Number(parts[1]); const maximum = parts[3] ? Infinity : Number(parts[2] ?? parts[1]);
  return minimum >= 1 && maximum >= minimum ? [minimum, maximum] : null;
}
function compareSize(actual: string, target: string): FactorStatus {
  if (normalized(actual) === normalized(target)) return "matched";
  const observed = sizeRange(actual); const desired = sizeRange(target);
  if (!observed || !desired) return "unknown";
  if (observed[0] >= desired[0] && observed[1] <= desired[1]) return "matched";
  if (observed[1] < desired[0] || observed[0] > desired[1]) return "mismatched";
  return "unknown";
}
export function categoryForScore(score: number) {
  return score >= SCORE_THRESHOLDS.high ? "High Fit" : score >= SCORE_THRESHOLDS.medium ? "Medium Fit" : "Low Fit";
}
export function scoreLead(facts: LeadFacts, icp: IcpContent) {
  const expected = { industry: icp.targetIndustries, country: icp.regions, companySize: [icp.companySize], jobTitle: icp.jobRoles };
  const factors = (Object.keys(SCORE_WEIGHTS) as Array<keyof LeadFacts>).map(field => {
    const value = facts[field]?.trim();
    const status: FactorStatus = !value ? "unknown" : field === "companySize" ? compareSize(value, icp.companySize) : expected[field].some(target => normalized(target) === normalized(value)) ? "matched" : "mismatched";
    const reason = !value ? "No stored evidence for this field." : status === "matched" ? field === "companySize" ? "Stored size matches or falls wholly within the target range." : "Stored value matches an ICP target after case and whitespace normalization." : status === "unknown" ? "Size labels cannot be compared, or the observed range only partly overlaps the target." : "Stored value does not match the ICP target.";
    return { field, value: value || null, expected: expected[field], status, reason, points: status === "matched" ? SCORE_WEIGHTS[field] : 0, maximum: SCORE_WEIGHTS[field] };
  });
  const score = factors.reduce((sum, factor) => sum + factor.points, 0);
  const knownMaximum = factors.filter(factor => factor.status !== "unknown").reduce((sum, factor) => sum + factor.maximum, 0);
  const possibleScore = score + 100 - knownMaximum;
  const category = categoryForScore(score);
  const missingEvidence = factors.some(factor => factor.status === "unknown");
  const borderline = [SCORE_THRESHOLDS.high, SCORE_THRESHOLDS.medium].some(threshold => Math.abs(score - threshold) <= SCORE_THRESHOLDS.borderlineMargin);
  const uncertain = missingEvidence || borderline;
  return { score, possibleScore, category, uncertain, missingEvidence, borderline, factors, version: SCORE_VERSION };
}
export function matchLead(facts: LeadFacts, icp: IcpContent) {
  const result = scoreLead(facts, icp);
  const required = result.factors.filter(factor => factor.field === "industry" || factor.field === "country");
  const status = required.some(factor => factor.status === "mismatched") ? "excluded" : required.some(factor => factor.status === "unknown") ? "uncertain" : "matched";
  return { status, reasons: required.map(factor => `${factor.field}: ${factor.status}. ${factor.reason}`) };
}
