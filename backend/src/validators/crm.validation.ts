export class InputError extends Error {
  fields: Record<string, string>;
  constructor(fields: Record<string, string>) { super("Check the highlighted fields."); this.fields = fields; }
}
export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InputError({ body: "Expected a JSON object." });
  return value as Record<string, unknown>;
}
export function isUuid(value: string) { return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value); }
export function pagination(query: Record<string, unknown>) {
  function number(value: unknown, fallback: number, maximum: number, field: string) {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > maximum || (field === "limit" && Number(value) < 1)) {
      throw new InputError({ [field]: `Use a whole number ${field === "limit" ? "from 1" : "from 0"} to ${maximum}.` });
    }
    return Number(value);
  }
  return { take: number(query.limit, 20, 100, "limit"), skip: number(query.offset, 0, 100000, "offset") };
}
const leadFields = ["email", "contactName", "country", "industry", "jobTitle"] as const;
export function leadInput(value: unknown, partial = false) {
  const body = objectBody(value);
  const errors: Record<string, string> = {};
  const result: { email?: string; contactName?: string | null; country?: string | null; industry?: string | null; jobTitle?: string | null } = {};
  for (const key of Object.keys(body)) if (!leadFields.includes(key as typeof leadFields[number])) errors[key] = "This field cannot be set manually.";
  if (!partial && body.email === undefined) errors.email = "Email is required.";
  if (partial && Object.keys(body).length === 0) errors.body = "Supply at least one editable field.";
  for (const field of leadFields) {
    if (!(field in body)) continue;
    const raw = body[field];
    if (field !== "email" && (raw === null || raw === "")) { result[field] = null; continue; }
    if (typeof raw !== "string" || raw.length > (field === "email" ? 254 : 200)) { errors[field] = "Enter a short text value."; continue; }
    const text = raw.trim();
    if (field === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) errors.email = "Enter a valid email.";
      else result.email = text.toLowerCase();
    } else result[field] = text || null;
  }
  if (Object.keys(errors).length) throw new InputError(errors);
  return result;
}
export function profileInput(value: unknown) {
  const body = objectBody(value);
  const errors: Record<string, string> = {};
  const allowed = ["description", "targetIndustries", "regions", "companySize", "notes"];
  for (const field of Object.keys(body)) if (!allowed.includes(field)) errors[field] = "Unknown field.";
  function text(field: string, maximum: number, required = true) {
    const raw = body[field];
    if (!required && (raw === undefined || raw === null)) return null;
    if (typeof raw !== "string" || raw.trim().length > maximum || (required && !raw.trim())) {
      errors[field] = `Enter ${required ? "nonempty " : ""}text up to ${maximum} characters.`; return "";
    }
    return raw.trim() || null;
  }
  function list(field: string) {
    const raw = body[field];
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > 20 || raw.some(item => typeof item !== "string" || !item.trim() || item.length > 100)) {
      errors[field] = "Enter 1-20 items, each up to 100 characters."; return [];
    }
    return [...new Set((raw as string[]).map(item => item.trim()))];
  }
  const result = { description: text("description", 5000)!, targetIndustries: list("targetIndustries"), regions: list("regions"), companySize: text("companySize", 100)!, notes: text("notes", 5000, false) };
  if (Object.keys(errors).length) throw new InputError(errors);
  return result;
}
