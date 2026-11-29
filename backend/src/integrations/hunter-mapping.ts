type JsonRecord = Record<string, unknown>;

class HunterMappingError extends Error {}

function record(value: unknown, field: string): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new HunterMappingError(`${field} must be an object.`);
  }
  return value as JsonRecord;
}

function text(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new HunterMappingError(`${field} must be text or null.`);
  }
  return value.trim() || null;
}

function domain(value: unknown, field: string): string {
  const normalized = text(value, field)?.toLowerCase();
  const domainPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (!normalized || normalized.length > 253 || !domainPattern.test(normalized)) {
    throw new HunterMappingError(`${field} must be a domain name.`);
  }
  return normalized;
}

function date(value: unknown, field: string): string | null {
  const normalized = text(value, field);
  if (normalized === null) return null;
  const parsed = new Date(normalized);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(normalized) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== normalized
  ) {
    throw new HunterMappingError(`${field} must be a valid YYYY-MM-DD date.`);
  }
  return normalized;
}

function source(value: unknown, index: number) {
  const field = `sources[${index}]`;
  const entry = record(value, field);
  const uri = text(entry.uri, `${field}.uri`);
  let url: URL;
  try {
    url = new URL(uri ?? "");
  } catch {
    throw new HunterMappingError(`${field}.uri must be an HTTP source URL.`);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new HunterMappingError(`${field}.uri must be an HTTP source URL without credentials.`);
  }
  const stillOnPage = entry.still_on_page;
  if (stillOnPage !== undefined && stillOnPage !== null && typeof stillOnPage !== "boolean") {
    throw new HunterMappingError(`${field}.still_on_page must be a boolean or null.`);
  }
  return {
    uri: url.href,
    domain: text(entry.domain, `${field}.domain`),
    extractedOn: date(entry.extracted_on, `${field}.extracted_on`),
    lastSeenOn: date(entry.last_seen_on, `${field}.last_seen_on`),
    stillOnPage: stillOnPage ?? null,
  };
}

function contact(value: unknown, retrievedAt: Date) {
  const entry = record(value, "contact");
  const email = text(entry.value, "value")?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HunterMappingError("value must be an email address.");
  }
  const firstName = text(entry.first_name, "first_name");
  const lastName = text(entry.last_name, "last_name");
  const confidence = entry.confidence ?? null;
  if (
    confidence !== null &&
    (typeof confidence !== "number" || !Number.isInteger(confidence) || confidence < 0 || confidence > 100)
  ) {
    throw new HunterMappingError("confidence must be an integer from 0 through 100 or null.");
  }
  const sources = entry.sources ?? [];
  if (!Array.isArray(sources) || sources.length > 20) {
    throw new HunterMappingError("sources must be an array of at most 20 entries.");
  }
  const verification = entry.verification == null ? {} : record(entry.verification, "verification");
  const verifiedDate = date(verification.date, "verification.date");
  return {
    provider: "hunter",
    sourceKey: null,
    email,
    contactName: [firstName, lastName].filter(Boolean).join(" ") || null,
    jobTitle: text(entry.position, "position"),
    // Domain Search does not establish a contact's location or industry.
    country: null,
    industry: null,
    confidence,
    sourceEvidence: {
      endpoint: "domain-search",
      emailType: text(entry.type, "type"),
      provenance: text(entry.provenance, "provenance"),
      sources: sources.map(source),
    },
    retrievedAt,
    verificationStatus: text(verification.status, "verification.status"),
    verifiedAt: verifiedDate === null ? null : new Date(verifiedDate),
  };
}

function company(entry: JsonRecord, retrievedAt: Date) {
  return {
    domain: domain(entry.domain, "data.domain"),
    name: text(entry.organization, "data.organization"),
    country: null,
    industry: null,
    headcount: null,
    provider: "hunter",
    sourceKey: null,
    sourceEvidence: { endpoint: "domain-search" },
    retrievedAt,
  };
}

export type HunterCompanyInput = ReturnType<typeof company>;
export type HunterContactInput = ReturnType<typeof contact>;
export type HunterMappingResult =
  | {
      ok: true;
      company: HunterCompanyInput | null;
      leads: HunterContactInput[];
      rejected: Array<{ index: number; reason: string }>;
    }
  | { ok: false; reason: string };

/** Maps a Domain Search response. Makes no network requests or database writes. */
export function mapHunterDomainSearchResponse(
  payload: unknown,
  retrievedAt = new Date(),
): HunterMappingResult {
  try {
    if (!(retrievedAt instanceof Date) || !Number.isFinite(retrievedAt.getTime())) {
      throw new HunterMappingError("retrievedAt must be a valid date.");
    }
    const data = record(record(payload, "response").data, "data");
    if (!Array.isArray(data.emails) || data.emails.length > 100) {
      throw new HunterMappingError("data.emails must be an array of at most 100 contacts.");
    }
    // Hunter uses a null domain with an empty list when no company is found.
    if (data.domain === null && data.emails.length === 0) {
      return { ok: true, company: null, leads: [], rejected: [] };
    }
    const mappedCompany = company(data, retrievedAt);
    const leads: HunterContactInput[] = [];
    const rejected: Array<{ index: number; reason: string }> = [];
    data.emails.forEach((entry, index) => {
      try {
        leads.push(contact(entry, retrievedAt));
      } catch (error) {
        if (!(error instanceof HunterMappingError)) throw error;
        rejected.push({ index, reason: error.message });
      }
    });
    return { ok: true, company: mappedCompany, leads, rejected };
  } catch (error) {
    if (!(error instanceof HunterMappingError)) throw error;
    return { ok: false, reason: error.message };
  }
}
