import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createReadStream } from "node:fs";
import { stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { Embeddings } from "@langchain/core/embeddings";

export const EMBEDDING_DIMENSIONS = 384;
export const MINILM_SPEC = Object.freeze({
  model: "Xenova/all-MiniLM-L6-v2", revision: "751bff37182d3f1213fa05d7196b954e230abad9",
  dimensions: EMBEDDING_DIMENSIONS, dtype: "q8", pooling: "mean", normalize: true,
  runtime: "transformers.js@3.8.1",
});
export type EmbeddingSpec = typeof MINILM_SPEC | { model: string; revision: string; dimensions: number; dtype: string; pooling: string; normalize: boolean; runtime: string };
export interface KnowledgeEmbeddings {
  readonly spec: EmbeddingSpec;
  embedDocuments(documents: string[]): Promise<number[][]>;
  embedQuery(question: string): Promise<number[]>;
}
export class EmbeddingError extends Error {
  constructor(message = "Local embeddings are unavailable. Run npm run embeddings:prepare --prefix backend, then retry.") { super(message); }
}
export const EMBEDDING_CACHE_DIRECTORY = fileURLToPath(new URL(import.meta.url.includes("/dist/src/") ? "../../../../.cache/embeddings/" : "../../../.cache/embeddings/", import.meta.url));
export const MODEL_ARTIFACT = { bytes: 22972370, sha256: "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1" } as const;
export const QUANTIZED_MODEL_FILE = join(EMBEDDING_CACHE_DIRECTORY, MINILM_SPEC.model, MINILM_SPEC.revision, "onnx", "model_quantized.onnx");
export async function inspectModelFile(path = QUANTIZED_MODEL_FILE, expected: { bytes: number; sha256: string } = MODEL_ARTIFACT) {
  let bytes: number;
  try { bytes = (await stat(path)).size; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return { exists: false, ready: false, bytes: 0 }; throw error; }
  if (bytes !== expected.bytes) return { exists: true, ready: false, bytes };
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return { exists: true, ready: hash.digest("hex") === expected.sha256, bytes };
}
/** Only the fixed, regenerable model-cache artifact is removed, never source documents. */
export async function discardIncompleteModel() {
  const status = await inspectModelFile();
  if (status.exists && !status.ready) { await unlink(QUANTIZED_MODEL_FILE); return true; }
  return false;
}
export function embeddingModelKey(spec: EmbeddingSpec) {
  if (!spec.model || spec.model.length > 200 || !spec.revision || spec.revision.length > 100 || spec.dimensions !== EMBEDDING_DIMENSIONS || !spec.normalize || spec.pooling !== "mean" || !spec.dtype || !spec.runtime) throw new EmbeddingError("Invalid embedding model metadata.");
  return createHash("sha256").update(JSON.stringify({ model: spec.model, revision: spec.revision, dimensions: spec.dimensions, dtype: spec.dtype, pooling: spec.pooling, normalize: spec.normalize, runtime: spec.runtime })).digest("hex");
}
export function validatedVector(value: unknown): number[] {
  if (!Array.isArray(value) || value.length !== EMBEDDING_DIMENSIONS || value.some(number => typeof number !== "number" || !Number.isFinite(number))) throw new EmbeddingError("Embedding output must contain 384 finite numbers.");
  const norm = Math.sqrt(value.reduce((sum, number) => sum + number * number, 0));
  if (Math.abs(norm - 1) > 0.02) throw new EmbeddingError("Embedding output must be normalized and nonzero.");
  return value.map(number => number / norm);
}
type Extractor = { embed(texts: string[]): Promise<unknown>; dispose(): Promise<void> };
export type ModelProgress = { status: string; file?: string; progress?: number; loaded?: number; total?: number };
type PipelineOptions = { allowDownload: boolean; cacheDirectory: string; onProgress?: (event: ModelProgress) => void };
export type PipelineFactory = (options: PipelineOptions) => Promise<Extractor>;
async function localPipeline(options: PipelineOptions): Promise<Extractor> {
  if (options.allowDownload) await discardIncompleteModel();
  else if (!(await inspectModelFile()).ready) throw new EmbeddingError("The cached embedding model is missing or incomplete. Run npm run embeddings:prepare --prefix backend.");
  const { pipeline } = await import("@huggingface/transformers");
  const extractor = await pipeline("feature-extraction", MINILM_SPEC.model, {
    revision: MINILM_SPEC.revision, dtype: "q8", device: "cpu",
    cache_dir: options.cacheDirectory, local_files_only: !options.allowDownload,
    session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 },
    progress_callback: event => options.onProgress?.(event),
  });
  if (!(await inspectModelFile()).ready) { await extractor.dispose(); throw new EmbeddingError("The cached model failed its size/checksum check. Run embeddings:prepare again."); }
  return { embed: async texts => (await extractor(texts, { pooling: "mean", normalize: true })).tolist(), dispose: async () => { await extractor.dispose(); } };
}
export class LocalMiniLmEmbeddings extends Embeddings implements KnowledgeEmbeddings {
  readonly spec = MINILM_SPEC;
  private extractor: Promise<Extractor> | undefined;
  private options: PipelineOptions;
  private factory: PipelineFactory;
  constructor(options: { allowDownload?: boolean; pipelineFactory?: PipelineFactory; onProgress?: (event: ModelProgress) => void } = {}) {
    super({ maxRetries: 0, maxConcurrency: 1 });
    this.options = { allowDownload: options.allowDownload === true, cacheDirectory: EMBEDDING_CACHE_DIRECTORY, onProgress: options.onProgress };
    this.factory = options.pipelineFactory ?? localPipeline;
  }
  async embedDocuments(documents: string[]): Promise<number[][]> {
    if (!documents.length) return [];
    if (documents.length > 32 || documents.some(text => typeof text !== "string" || !text.trim() || text.length > 4000)) throw new EmbeddingError("Embed 1-32 nonempty texts of at most 4000 characters.");
    return this.caller.call(async () => {
      try {
        this.extractor ??= this.factory(this.options);
        const output = await (await this.extractor).embed(documents);
        if (!Array.isArray(output) || output.length !== documents.length) throw new EmbeddingError("Embedding output does not match the number of input texts.");
        return output.map(validatedVector);
      } catch (error) {
        // Permit an explicit later retry after the user prepares the model cache.
        if (this.extractor) { try { await (await this.extractor).dispose(); } catch { /* Failed loads have no usable session. */ } }
        this.extractor = undefined;
        if (error instanceof EmbeddingError) throw error;
        throw new EmbeddingError();
      }
    });
  }
  async embedQuery(question: string) { return (await this.embedDocuments([question]))[0]; }
  async dispose() {
    if (this.extractor) { try { await (await this.extractor).dispose(); } finally { this.extractor = undefined; } }
  }
}
let shared: LocalMiniLmEmbeddings | undefined;
export function getKnowledgeEmbeddings() { shared ??= new LocalMiniLmEmbeddings(); return shared; }
