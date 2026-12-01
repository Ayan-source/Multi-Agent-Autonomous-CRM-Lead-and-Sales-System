import { createHash } from "node:crypto";
import type { SearchDatabase } from "./discovery-budget.service.ts";
export const suppressionHash = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
export async function isSuppressed(database: SearchDatabase, ownerId: string, email: string) {
  return Boolean(await database.suppression.findUnique({ where: { ownerId_emailHash: { ownerId, emailHash: suppressionHash(email) } }, select: { id: true } }));
}
