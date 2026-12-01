import { Prisma } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { InputError } from "../validators/crm.validation.ts";
import { knowledgeSearchInput } from "../validators/knowledge-search.validation.ts";
import { embeddingModelKey, getKnowledgeEmbeddings, validatedVector, type KnowledgeEmbeddings } from "./ai/embeddings.ts";
import { EmbeddingBusyError } from "./knowledge-index.service.ts";

export const RETRIEVAL_POLICY = { version: "cosine-v1", minSimilarity: 0.35, maxResults: 10 } as const;
type SourceStatus = { documentId: string; sourceName: string; version: string; sourceLocation: string; totalChunks: number; indexedChunks: number };
export type KnowledgePassage = { chunkId: string; documentId: string; sourceName: string; version: string; sourceLocation: string; text: string; position: number; startOffset: number; endOffset: number; similarity: number };
function chosenSources(ownerId: string, profileId: string, documentIds?: string[]) {
  return documentIds ? Prisma.sql`SELECT d.id, d.source_name, d.version, d.source_location FROM knowledge_documents d
    WHERE d.owner_id = ${ownerId}::uuid AND d.profile_id = ${profileId}::uuid AND d.id IN (${Prisma.join(documentIds.map(id => Prisma.sql`${id}::uuid`))})` :
    Prisma.sql`SELECT DISTINCT ON (d.source_name) d.id, d.source_name, d.version, d.source_location FROM knowledge_documents d
      WHERE d.owner_id = ${ownerId}::uuid AND d.profile_id = ${profileId}::uuid ORDER BY d.source_name, d.created_at DESC, d.id DESC`;
}
export function createKnowledgeRetrievalService(database: () => SearchDatabase = getDatabase, provider: () => KnowledgeEmbeddings = getKnowledgeEmbeddings) {
  const pending = new Map<string, Promise<Awaited<ReturnType<typeof perform>>>>();
  async function perform(ownerId: string, input: ReturnType<typeof knowledgeSearchInput>, embeddings: KnowledgeEmbeddings, modelKey: string) {
    const chosen = chosenSources(ownerId, input.profileId, input.documentIds);
    const sources = await database().$queryRaw<SourceStatus[]>(Prisma.sql`WITH chosen AS (${chosen})
      SELECT d.id AS "documentId", d.source_name AS "sourceName", d.version, d.source_location AS "sourceLocation",
        count(c.id)::integer AS "totalChunks", count(e.chunk_id)::integer AS "indexedChunks"
      FROM chosen d LEFT JOIN knowledge_chunks c ON c.document_id = d.id
      LEFT JOIN knowledge_embeddings e ON e.chunk_id = c.id AND e.model_key = ${modelKey}
        AND e.input_hash = encode(sha256(convert_to(c.text, 'UTF8')), 'hex') AND e.dimensions = 384
      GROUP BY d.id, d.source_name, d.version, d.source_location ORDER BY d.source_name, d.id`);
    if (input.documentIds && sources.length !== input.documentIds.length) throw new CompanySearchNotFoundError("One or more source versions were not found in this owned business profile.");
    if (new Set(sources.map(source => source.sourceName)).size !== sources.length) throw new InputError({ documentIds: "Choose only one version of each source name to avoid mixing historical product facts." });
    const unprepared = sources.filter(source => !source.totalChunks || source.indexedChunks !== source.totalChunks);
    const meta = { profileId: input.profileId, sourceCount: sources.length, preparedSources: sources.length - unprepared.length,
      unpreparedSources: unprepared.slice(0, 20).map(source => ({ documentId: source.documentId, sourceName: source.sourceName, version: source.version })),
      model: embeddings.spec, policy: RETRIEVAL_POLICY, selection: input.documentIds ? "explicit_versions" : "latest_version_per_source",
    };
    if (!sources.length) return { ...meta, status: "no_sources", passages: [] as KnowledgePassage[] };
    if (unprepared.length === sources.length) return { ...meta, status: "not_prepared", passages: [] as KnowledgePassage[] };
    const vector = validatedVector(await embeddings.embedQuery(input.question));
    const rows = await database().$queryRaw<KnowledgePassage[]>(Prisma.sql`WITH chosen AS (${chosen}), ready AS (
      SELECT d.id FROM chosen d JOIN knowledge_chunks c ON c.document_id = d.id
      LEFT JOIN knowledge_embeddings e ON e.chunk_id = c.id AND e.model_key = ${modelKey}
        AND e.input_hash = encode(sha256(convert_to(c.text, 'UTF8')), 'hex') AND e.dimensions = 384
      GROUP BY d.id HAVING count(c.id) = count(e.chunk_id) AND count(c.id) > 0
    ), ranked AS (
      SELECT c.id AS "chunkId", d.id AS "documentId", d.source_name AS "sourceName", d.version,
        d.source_location AS "sourceLocation", c.text, c.position, c.start_offset AS "startOffset", c.end_offset AS "endOffset",
        (1 - (e.embedding <=> ${JSON.stringify(vector)}::vector))::double precision AS similarity
      FROM ready r JOIN chosen d ON d.id = r.id JOIN knowledge_chunks c ON c.document_id = d.id
      JOIN knowledge_embeddings e ON e.chunk_id = c.id AND e.model_key = ${modelKey}
    ) SELECT * FROM ranked WHERE similarity >= ${RETRIEVAL_POLICY.minSimilarity}
      ORDER BY similarity DESC, "documentId" ASC, position ASC LIMIT ${input.limit}`);
    const passages = rows.filter(row => Number.isFinite(row.similarity) && row.similarity >= RETRIEVAL_POLICY.minSimilarity)
      .map(row => ({ ...row, similarity: Math.min(1, Math.max(-1, row.similarity)) }));
    return { ...meta, status: passages.length ? "matched" : "no_match", passages };
  }
  return {
    async retrieveKnowledge(ownerId: string, value: unknown) {
      const input = knowledgeSearchInput(value);
      if (!await database().businessProfile.findFirst({ where: { id: input.profileId, ownerId }, select: { id: true } })) throw new CompanySearchNotFoundError("Business profile not found.");
      const embeddings = provider(); const modelKey = embeddingModelKey(embeddings.spec);
      const key = JSON.stringify([ownerId, input, modelKey]); const existing = pending.get(key); if (existing) return existing;
      if (pending.size >= 2) throw new EmbeddingBusyError("Knowledge search is busy. Try again shortly.");
      const operation = perform(ownerId, input, embeddings, modelKey); pending.set(key, operation);
      try { return await operation; } finally { if (pending.get(key) === operation) pending.delete(key); }
    },
  };
}
