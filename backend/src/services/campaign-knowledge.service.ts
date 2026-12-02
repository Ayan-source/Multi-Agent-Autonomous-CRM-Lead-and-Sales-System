import type { PrismaClient } from "../generated/prisma/client.ts";
import { createKnowledgeDocumentsService } from "./knowledge-documents.service.ts";
import { createKnowledgeIndexService } from "./knowledge-index.service.ts";
import { knowledgeDocumentInput } from "../validators/knowledge.validation.ts";
import type { KnowledgeEmbeddings } from "./ai/embeddings.ts";
import { getDatabase } from "../database.ts";
/** The source is the user's actual description/notes, never fabricated product facts. */
export function createCampaignKnowledgeService(database: () => PrismaClient = getDatabase, embeddings?: () => KnowledgeEmbeddings) {
    return {
        async prepare(ownerId: string, profileId: string) {
            const profile = await database().businessProfile.findFirstOrThrow({ where: { id: profileId, ownerId } });
            const input = knowledgeDocumentInput({ sourceName: "Business profile brief", version: `profile-${profile.updatedAt.getTime().toString(36)}`, sourceLocation: "Business description and notes supplied by this profile's owner", text: [profile.description, profile.notes].filter(Boolean).join("\n\n") });
            const brief = await createKnowledgeDocumentsService(database).create(ownerId, profileId, input);
            const documents = await database().knowledgeDocument.findMany({ where: { ownerId, profileId }, take: 101, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, sourceName: true } });
            if (documents.length > 100)
                throw new Error("Too many source versions for automatic preparation.");
            const latest = new Map<string, string>();
            for (const row of documents)
                if (!latest.has(row.sourceName))
                    latest.set(row.sourceName, row.id);
            if (latest.size > 10)
                throw new Error("Prepare additional sources from Product knowledge.");
            const index = createKnowledgeIndexService(database, embeddings);
            for (const id of latest.values())
                await index.ingest(ownerId, id);
            return { briefId: brief.id, preparedDocuments: latest.size };
        },
    };
}
