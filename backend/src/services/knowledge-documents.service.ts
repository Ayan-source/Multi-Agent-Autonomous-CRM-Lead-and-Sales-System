import { createHash, randomUUID } from "node:crypto";
import { getDatabase } from "../database.ts";
import { isUuid } from "../validators/crm.validation.ts";
import type { knowledgeDocumentInput } from "../validators/knowledge.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { inTransaction } from "./hunter-budget.service.ts";
import { CHUNK_VERSION, knowledgeChunks } from "./knowledge-chunks.service.ts";

export class KnowledgeConflictError extends Error {}
const include = { chunks: { orderBy: { position: "asc" as const } } };
export function createKnowledgeDocumentsService(database: () => SearchDatabase = getDatabase) {
  async function profile(ownerId: string, profileId: string) {
    const row = isUuid(profileId) ? await database().businessProfile.findFirst({ where: { id: profileId, ownerId } }) : null;
    if (!row) throw new CompanySearchNotFoundError("Business profile not found."); return row;
  }
  return {
    async create(ownerId: string, profileId: string, input: ReturnType<typeof knowledgeDocumentInput>) {
      const owned = await profile(ownerId, profileId);
      const contentHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      return inTransaction(database(), async tx => {
        const locked = await tx.businessProfile.updateMany({ where: { id: profileId, ownerId, updatedAt: owned.updatedAt }, data: { updatedAt: owned.updatedAt } });
        if (locked.count !== 1) throw new KnowledgeConflictError("The business profile changed. Reload before saving knowledge.");
        const existing = await tx.knowledgeDocument.findUnique({ where: { ownerId_profileId_sourceName_version: { ownerId, profileId, sourceName: input.sourceName, version: input.version } }, include });
        if (existing) {
          if (existing.contentHash !== contentHash || existing.chunkVersion !== CHUNK_VERSION) throw new KnowledgeConflictError("This source version already has different content. Use a new version to preserve its history.");
          return existing;
        }
        const id = randomUUID();
        return tx.knowledgeDocument.create({ data: { id, ownerId, profileId, ...input, contentHash, chunkVersion: CHUNK_VERSION,
          chunks: { create: knowledgeChunks(id, input.text) },
        }, include });
      });
    },
    async list(ownerId: string, profileId: string, take: number, skip: number) {
      await profile(ownerId, profileId);
      const rows = await database().knowledgeDocument.findMany({ where: { ownerId, profileId }, take: take + 1, skip,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: {
          id: true, profileId: true, sourceName: true, version: true, sourceLocation: true, createdAt: true, _count: { select: { chunks: true } },
        },
      });
      return { documents: rows.slice(0, take), nextOffset: rows.length > take ? skip + take : null };
    },
    async detail(ownerId: string, id: string) {
      const row = isUuid(id) ? await database().knowledgeDocument.findFirst({ where: { id, ownerId, profile: { ownerId } }, include }) : null;
      if (!row) throw new CompanySearchNotFoundError("Knowledge document not found."); return row;
    },
    async remove(ownerId: string, id: string) {
      const document = isUuid(id) ? await database().knowledgeDocument.findFirst({ where: { id, ownerId, profile: { ownerId } }, select: { profileId: true } }) : null;
      if (!document) throw new CompanySearchNotFoundError("Knowledge document not found.");
      const owned = await profile(ownerId, document.profileId);
      await inTransaction(database(), async tx => {
        const locked = await tx.businessProfile.updateMany({ where: { id: owned.id, ownerId, updatedAt: owned.updatedAt }, data: { updatedAt: owned.updatedAt } });
        if (locked.count !== 1) throw new KnowledgeConflictError("The profile changed. Reload before deleting knowledge.");
        const removed = await tx.knowledgeDocument.deleteMany({ where: { id, ownerId, profileId: owned.id } });
        if (!removed.count) throw new CompanySearchNotFoundError("Knowledge document not found.");
      });
    },
  };
}
