import type { IcpContent } from "../ai/icp.ts";

export const SCORE_VERSION = "rules-v1";
export const SCORE_WEIGHTS = { industry: 35, country: 25, companySize: 20, jobTitle: 20 } as const;
type Facts = { industry?: string | null; country?: string | null; companySize?: string | null; jobTitle?: string | null };
function normalized(text: string) { return text.trim().toLowerCase(); }
export function scoreLead(facts: Facts, icp: IcpContent) {
  const expected = { industry: icp.targetIndustries, country: icp.regions, companySize: [icp.companySize], jobTitle: icp.jobRoles };
  const factors = (Object.keys(SCORE_WEIGHTS) as Array<keyof Facts>).map(field => {
    const value = facts[field]?.trim();
    const status = !value ? "unknown" : expected[field].some(target => normalized(target) === normalized(value)) ? "matched" : "mismatched";
    return { field, value: value || null, status, points: status === "matched" ? SCORE_WEIGHTS[field] : 0, maximum: SCORE_WEIGHTS[field] };
  });
  const score = factors.reduce((sum, factor) => sum + factor.points, 0);
  const knownMaximum = factors.filter(factor => factor.status !== "unknown").reduce((sum, factor) => sum + factor.maximum, 0);
  const possibleScore = score + 100 - knownMaximum;
  const category = score >= 75 ? "High Fit" : score >= 40 ? "Medium Fit" : "Low Fit";
  const uncertain = factors.some(factor => factor.status === "unknown") || Math.abs(score - 75) <= 5 || Math.abs(score - 40) <= 5;
  return { score, possibleScore, category, uncertain, factors, version: SCORE_VERSION };
}
export function matchLead(facts: Facts, icp: IcpContent) {
  const result = scoreLead(facts, icp);
  const required = result.factors.filter(factor => factor.field === "industry" || factor.field === "country");
  const status = required.some(factor => factor.status === "mismatched") ? "excluded" : required.some(factor => factor.status === "unknown") ? "uncertain" : "matched";
  return { status, reasons: required.map(factor => `${factor.field}: ${factor.status}`) };
}
