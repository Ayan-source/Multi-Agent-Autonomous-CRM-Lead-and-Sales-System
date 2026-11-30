import type { PrismaClient, Prisma } from "../generated/prisma/client.ts";
import { isUuid } from "../validators/crm.validation.ts";

// Canonical JSON makes key ordering irrelevant when checking an idempotent retry.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  return JSON.stringify(value);
}
export async function recordActivity(database: PrismaClient, input: {
  leadId: string; type: string; details: Prisma.InputJsonObject; idempotencyKey: string;
}) {
  if (!isUuid(input.leadId) || !/^[a-z][a-z0-9_]{0,63}$/.test(input.type) ||
      !/^[a-zA-Z0-9:_-]{1,200}$/.test(input.idempotencyKey) || !input.details || Array.isArray(input.details) || typeof input.details !== "object") {
    throw new Error("Invalid activity input.");
  }
  const details = JSON.parse(JSON.stringify(input.details)) as Prisma.InputJsonObject;
  if (JSON.stringify(details).length > 20000) throw new Error("Activity details are too large.");
  const row = await database.activity.upsert({ where: { idempotencyKey: input.idempotencyKey }, update: {}, create: { ...input, details } });
  if (row.leadId !== input.leadId || row.type !== input.type || canonical(row.details) !== canonical(details)) {
    throw new Error("Idempotency key already belongs to another activity.");
  }
  return row;
}
