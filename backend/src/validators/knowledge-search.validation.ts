import { InputError, isUuid, objectBody } from "./crm.validation.ts";

export function knowledgeSearchInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["profileId", "question", "limit", "documentIds"].includes(key))) throw new InputError({ body: "Only profileId, question, limit and optional documentIds may be supplied." });
  if (typeof body.profileId !== "string" || !isUuid(body.profileId)) throw new InputError({ profileId: "Choose a valid business profile." });
  if (typeof body.question !== "string" || !body.question.trim() || body.question.length > 1000 || /[\u0000\uD800-\uDFFF]/u.test(body.question)) throw new InputError({ question: "Enter a question from 1 to 1000 valid text characters." });
  const limit = body.limit ?? 5;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 10) throw new InputError({ limit: "Choose 1-10 passages." });
  let documentIds: string[] | undefined;
  if (body.documentIds !== undefined) {
    if (!Array.isArray(body.documentIds) || !body.documentIds.length || body.documentIds.length > 10 || body.documentIds.some(id => typeof id !== "string" || !isUuid(id)) || new Set(body.documentIds).size !== body.documentIds.length) throw new InputError({ documentIds: "Choose 1-10 distinct source version IDs." });
    documentIds = [...body.documentIds as string[]].sort();
  }
  return { profileId: body.profileId, question: body.question.trim(), limit, documentIds };
}
