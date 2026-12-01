import { InputError, objectBody } from "./crm.validation.ts";

export function knowledgeDocumentInput(value: unknown) {
  const body = objectBody(value);
  const allowed = ["sourceName", "version", "sourceLocation", "text"];
  if (Object.keys(body).some(key => !allowed.includes(key))) throw new InputError({ body: "Only sourceName, version, sourceLocation and text may be supplied." });
  function text(field: string, maximum: number, fallback?: string) {
    const raw = body[field] ?? fallback;
    if (typeof raw !== "string" || !raw.trim() || raw.trim().length > maximum || raw.includes("\u0000") || /[\uD800-\uDFFF]/u.test(raw)) throw new InputError({ [field]: `Enter valid text from 1 to ${maximum} characters.` });
    return raw.replace(/\r\n?/g, "\n").trim();
  }
  const result = { sourceName: text("sourceName", 120), version: text("version", 40, "v1"), sourceLocation: text("sourceLocation", 500, "User-provided product notes"), text: text("text", 20000) };
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:HUNTER_API_KEY|GROQ_API_KEY|DATABASE_URL)\s*[:=]\s*\S+/i.test(result.text)) throw new InputError({ text: "Remove credentials and private keys from product knowledge." });
  return result;
}
