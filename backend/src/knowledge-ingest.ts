import { getDatabase } from "./database.ts";
import { normalizeUserEmail } from "./services/users.service.ts";
import { createKnowledgeIndexService } from "./services/knowledge-index.service.ts";
import { getKnowledgeEmbeddings, EmbeddingError } from "./services/ai/embeddings.ts";
import { isUuid } from "./validators/crm.validation.ts";

let database;
try {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some(arg => arg !== "--dry-run")) throw new Error("Invalid arguments");
  const documentId = process.env.KNOWLEDGE_DOCUMENT_ID ?? "";
  if (!isUuid(documentId)) throw new Error("Missing document ID");
  const email = normalizeUserEmail(process.env.KNOWLEDGE_OWNER_EMAIL ?? "");
  database = getDatabase();
  const owner = await database.user.findUnique({ where: { email }, select: { id: true } });
  if (!owner) throw new Error("Missing owner");
  const service = createKnowledgeIndexService(() => database!);
  const result = args.includes("--dry-run") ? await service.status(owner.id, documentId) : await service.ingest(owner.id, documentId);
  console.log(JSON.stringify({ ...result, dryRun: args.includes("--dry-run") }, null, 2));
} catch (error) {
  console.error(error instanceof EmbeddingError ? error.message : "Knowledge ingestion failed. Check KNOWLEDGE_OWNER_EMAIL, KNOWLEDGE_DOCUMENT_ID, database availability and migrations. The document must belong to that user. Use the signed-in product knowledge screen for normal document preparation.");
  process.exitCode = 1;
} finally {
  await database?.$disconnect();
  try { await getKnowledgeEmbeddings().dispose(); } catch { /* Setup errors were already reported safely. */ }
}
