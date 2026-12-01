import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { inTransaction } from "./hunter-budget.service.ts";
import { embeddingModelKey, getKnowledgeEmbeddings, validatedVector, EmbeddingError, type KnowledgeEmbeddings } from "./ai/embeddings.ts";

export class EmbeddingBusyError extends Error {}
const inputHash = (text: string) => createHash("sha256").update(text).digest("hex");
export function createKnowledgeIndexService(database: () => SearchDatabase = getDatabase, provider: () => KnowledgeEmbeddings = getKnowledgeEmbeddings) {
  const pending = new Map<string, Promise<Awaited<ReturnType<typeof perform>>>>();
  async function ownedDocument(ownerId: string, documentId: string) {
    const document = isUuid(documentId) ? await database().knowledgeDocument.findFirst({ where: { id: documentId, ownerId, profile: { ownerId } }, include: { chunks: { orderBy: { position: "asc" } } } }) : null;
    if (!document) throw new CompanySearchNotFoundError("Knowledge document not found."); return document;
  }
  async function existing(documentId: string, modelKey: string) {
    return database().knowledgeEmbedding.findMany({ where: { modelKey, chunk: { documentId } }, select: { chunkId: true, inputHash: true } });
  }
  async function perform(ownerId: string, documentId: string, embeddings: KnowledgeEmbeddings, modelKey: string) {
    const document = await ownedDocument(ownerId, documentId);
    const previous = await existing(documentId, modelKey);
    const chunks = document.chunks.filter(chunk => !previous.some(row => row.chunkId === chunk.id && row.inputHash === inputHash(chunk.text)));
    if (!chunks.length) return { documentId, indexedChunks: document.chunks.length, totalChunks: document.chunks.length, written: 0, reused: document.chunks.length, modelKey, model: embeddings.spec };
    // Compute outside the transaction; a missing model or invalid batch writes nothing.
    const vectors: number[][] = [];
    for (let offset = 0; offset < chunks.length; offset += 8) {
      const batch = chunks.slice(offset, offset + 8);
      const output = await embeddings.embedDocuments(batch.map(chunk => chunk.text));
      if (output.length !== batch.length) throw new EmbeddingError("Embedding count does not match the source passages.");
      vectors.push(...output.map(validatedVector));
    }
    const written = await inTransaction(database(), async tx => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM knowledge_documents WHERE id = ${documentId}::uuid AND owner_id = ${ownerId}::uuid FOR UPDATE`;
      if (!locked.length) throw new CompanySearchNotFoundError("Knowledge document was removed during indexing.");
      let changed = 0;
      for (const [index, chunk] of chunks.entries()) {
        changed += await tx.$executeRaw`INSERT INTO knowledge_embeddings (chunk_id, model_key, model, revision, dimensions, input_hash, embedding)
          SELECT c.id, ${modelKey}, ${embeddings.spec.model}, ${embeddings.spec.revision}, ${embeddings.spec.dimensions}, ${inputHash(chunk.text)}, ${JSON.stringify(vectors[index])}::vector
          FROM knowledge_chunks c JOIN knowledge_documents d ON d.id = c.document_id
          WHERE c.id = ${chunk.id} AND d.id = ${documentId}::uuid AND d.owner_id = ${ownerId}::uuid
          ON CONFLICT (chunk_id, model_key) DO UPDATE SET embedding = EXCLUDED.embedding, input_hash = EXCLUDED.input_hash, created_at = CURRENT_TIMESTAMP
          WHERE knowledge_embeddings.input_hash <> EXCLUDED.input_hash`;
      }
      return changed;
    });
    return { documentId, indexedChunks: document.chunks.length, totalChunks: document.chunks.length, written, reused: document.chunks.length - written, modelKey, model: embeddings.spec };
  }
  return {
    async status(ownerId: string, documentId: string) {
      const document = await ownedDocument(ownerId, documentId); const embeddings = provider(); const modelKey = embeddingModelKey(embeddings.spec);
      const rows = await existing(documentId, modelKey);
      const indexedChunks = document.chunks.filter(chunk => rows.some(row => row.chunkId === chunk.id && row.inputHash === inputHash(chunk.text))).length;
      return { documentId, indexedChunks, totalChunks: document.chunks.length, modelKey, model: embeddings.spec };
    },
    async ingest(ownerId: string, documentId: string) {
      await ownedDocument(ownerId, documentId);
      const embeddings = provider(); const modelKey = embeddingModelKey(embeddings.spec); const key = `${ownerId}:${documentId}:${modelKey}`;
      const current = pending.get(key); if (current) return current;
      if (pending.size >= 2) throw new EmbeddingBusyError("Document preparation is busy. Try again shortly.");
      const operation = perform(ownerId, documentId, embeddings, modelKey); pending.set(key, operation);
      try { return await operation; } finally { if (pending.get(key) === operation) pending.delete(key); }
    },
  };
}
