import { InputError, isUuid, objectBody } from "./crm.validation.ts";

export function qualificationInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).length !== 1 || typeof body.icpId !== "string" || !isUuid(body.icpId)) throw new InputError({ icpId: "Choose one valid owned ICP. No score, owner, or approval fields may be supplied." });
  return { icpId: body.icpId };
}
export function reviewDecisionInput(value: unknown) {
  const body = objectBody(value);
  if (Object.keys(body).some(key => !["decision", "reason"].includes(key)) || !["approved", "rejected"].includes(String(body.decision))) throw new InputError({ decision: "Choose approved or rejected." });
  if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 1000) throw new InputError({ reason: "Enter a reason from 1 to 1000 characters." });
  return { decision: body.decision as "approved" | "rejected", reason: body.reason.trim() };
}
