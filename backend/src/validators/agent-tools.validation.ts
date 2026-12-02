import { InputError, isUuid, objectBody } from "./crm.validation.ts";

export const AGENT_TOOL_NAMES = ["findLeads", "scoreLead", "retrieveKnowledge", "saveCrmActivity", "searchCompanies", "findBusinessContacts", "verifyBusinessEmail"] as const;
export type AgentToolName = typeof AGENT_TOOL_NAMES[number];
export type AgentToolArguments = { limit?: number; leadId?: string; prospectId?: string; question?: string };
const allowed: Record<AgentToolName, string[]> = {
  findLeads: ["limit"], scoreLead: ["leadId"], retrieveKnowledge: ["question", "limit"], saveCrmActivity: ["leadId"],
  searchCompanies: ["limit"], findBusinessContacts: ["prospectId", "limit"], verifyBusinessEmail: ["leadId"],
};
export function agentToolInput(name: AgentToolName, value: unknown): AgentToolArguments {
  if (!AGENT_TOOL_NAMES.includes(name)) throw new InputError({ tool: "Unknown tool." });
  const body = objectBody(value);
  if (Object.keys(body).some(key => !allowed[name].includes(key))) throw new InputError({ tool: "Unsupported tool argument." });
  const result: AgentToolArguments = {};
  for (const key of ["leadId", "prospectId"] as const) if (allowed[name].includes(key)) {
    if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ [key]: "Choose a valid saved record." });
    result[key] = body[key];
  }
  if (allowed[name].includes("limit")) {
    const maximum = name === "searchCompanies" ? 100 : name === "findBusinessContacts" ? 10 : 3;
    const limit = body.limit ?? maximum;
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > maximum) throw new InputError({ limit: `Use a limit from 1 to ${maximum}.` });
    result.limit = limit;
  }
  if (name === "retrieveKnowledge") {
    if (typeof body.question !== "string" || !body.question.trim() || body.question.length > 1000 || /[\u0000\uD800-\uDFFF]/u.test(body.question)) throw new InputError({ question: "Use 1-1000 valid text characters." });
    result.question = body.question.trim();
  }
  return result;
}

export function agentResearchDecision(raw: string) {
  if (raw.length > 4000) throw new InputError({ model: "Oversized research decision." });
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new InputError({ model: "Expected a JSON research decision." }); }
  const body = objectBody(value);
  if (Object.keys(body).some(key=>!["arguments","tool","reason"].includes(key)) || !Object.hasOwn(body,"arguments") || typeof body.tool !== "string") throw new InputError({ model: "Invalid research decision." });
  if(body.reason!==undefined&&(typeof body.reason!=="string"||!body.reason.trim()||body.reason.length>300||/[\u0000-\u001f]/.test(body.reason)))throw new InputError({model:"Use a short decision summary."});
  const reason=typeof body.reason==="string"?body.reason.trim():undefined;
  if (body.tool === "finish") {
    if (Object.keys(objectBody(body.arguments)).length) throw new InputError({ model: "Finish takes no arguments." });
    return { tool: "finish" as const, arguments: {},...(reason?{reason}:{}) };
  }
  if (!AGENT_TOOL_NAMES.includes(body.tool as AgentToolName)) throw new InputError({ model: "Unknown research tool." });
  const name = body.tool as AgentToolName;
  return { tool: name, arguments: agentToolInput(name, body.arguments),...(reason?{reason}:{}) };
}

/** Whitelist tool output fields before they enter a model observation or saved audit summary. */
export function agentToolOutput(name: AgentToolName, value: unknown): Record<string, unknown> {
  const body = objectBody(value);
  const uuid = (key: string) => { if (typeof body[key] !== "string" || !isUuid(body[key])) throw new InputError({ tool: "Invalid tool reference." }); return body[key]; };
  const source = () => { if (!["live", "cached", "saved"].includes(String(body.source))) throw new InputError({ tool: "Invalid tool provenance." }); return body.source; };
  const list = (key: string) => { const maximum = key === "companies" ? 100 : key === "contacts" ? 10 : 3; if (!Array.isArray(body[key]) || body[key].length > maximum) throw new InputError({ tool: "Invalid tool result list." }); return body[key] as unknown[]; };
  const sourceUrls = Array.isArray(body.sourceUrls) ? body.sourceUrls.slice(0, 10).filter((item): item is string => typeof item === "string" && item.length <= 1000) : [];
  if (name === "findLeads") {
    const leadIds = list("leadIds"); if (leadIds.some(id => typeof id !== "string" || !isUuid(id)) || new Set(leadIds).size !== leadIds.length) throw new InputError({ tool: "Invalid lead references." });
    return { leadIds };
  }
  if (name === "saveCrmActivity") return { activityId: uuid("activityId") };
  if (name === "verifyBusinessEmail") {
    if (typeof body.status !== "string" || !body.status || body.status.length > 100) throw new InputError({ tool: "Invalid verification status." });
    return { verificationId: uuid("verificationId"), status: body.status, source: source(), sourceUrls };
  }
  if (name === "scoreLead") {
    if (typeof body.score !== "number" || !Number.isFinite(body.score) || body.score < 0 || body.score > 100 || typeof body.uncertain !== "boolean" || !["High Fit", "Medium Fit", "Low Fit"].includes(String(body.category)) || !["blocked", "pending_review", "ready"].includes(String(body.gate))) throw new InputError({ tool: "Invalid qualification result." });
    if (body.reviewId !== null && (typeof body.reviewId !== "string" || !isUuid(body.reviewId))) throw new InputError({ tool: "Invalid review reference." });
    return { qualificationId: uuid("qualificationId"), reviewId: body.reviewId, score: body.score, category: body.category, uncertain: body.uncertain, gate: body.gate };
  }
  if (name === "retrieveKnowledge") {
    if (!["matched", "no_match", "no_sources", "not_prepared"].includes(String(body.status))) throw new InputError({ tool: "Invalid retrieval status." });
    const passages = list("passages").map(value => {
      const passage = objectBody(value);
      if (typeof passage.chunkId !== "string" || !/^[a-f0-9]{64}$/.test(passage.chunkId) || typeof passage.documentId !== "string" || !isUuid(passage.documentId) || typeof passage.text !== "string" || passage.text.length > 1000) throw new InputError({ tool: "Invalid retrieved passage." });
      return Object.fromEntries(["chunkId", "documentId", "text", "sourceName", "version", "sourceLocation", "position", "startOffset", "endOffset", "similarity"].map(key => [key, passage[key]]));
    });
    return { status: body.status, passages, sourceUrls };
  }
  if (name === "searchCompanies") {
    const companies = list("companies").map(value => {
      const company = objectBody(value);
      if (typeof company.domain !== "string" || company.domain.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(company.domain) || (company.name !== null && (typeof company.name !== "string" || company.name.length > 300)) || (company.prospectId !== null && (typeof company.prospectId !== "string" || !isUuid(company.prospectId)))) throw new InputError({ tool: "Invalid company result." });
      return { domain: company.domain, name: company.name, prospectId: company.prospectId };
    });
    return { searchId: uuid("searchId"), source: source(), companies, sourceUrls, requiresCompanyReview: companies.some(company => company.prospectId === null) };
  }
  const contacts = list("contacts").map(value => {
    const contact = objectBody(value);
    if (typeof contact.email !== "string" || contact.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) || (contact.leadId !== null && (typeof contact.leadId !== "string" || !isUuid(contact.leadId)))) throw new InputError({ tool: "Invalid contact result." });
    return { email: contact.email, leadId: contact.leadId, confidence: typeof contact.confidence === "number" && Number.isInteger(contact.confidence) && contact.confidence >= 0 && contact.confidence <= 100 ? contact.confidence : null };
  });
  return { searchId: uuid("searchId"), source: source(), contacts, sourceUrls, requiresContactReview: contacts.some(contact => contact.leadId === null) };
}
