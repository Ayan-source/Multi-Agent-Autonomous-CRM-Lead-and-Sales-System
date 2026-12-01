import { LocalMiniLmEmbeddings, MINILM_SPEC, EMBEDDING_CACHE_DIRECTORY, discardIncompleteModel, inspectModelFile, EmbeddingError } from "./services/ai/embeddings.ts";

const args = process.argv.slice(2);
if (args.some(arg => arg !== "--offline") || args.length > 1) {
  console.error("Use npm run embeddings:prepare --prefix backend to download, or npm run embeddings:check --prefix backend for an offline check."); process.exit(1);
}
const offline = args.includes("--offline");
const progress = new Map<string, number>();
const embeddings = new LocalMiniLmEmbeddings({ allowDownload: !offline, onProgress: event => {
  const file = event.file?.split(/[\\/]/).at(-1) ?? "model";
  if (!/^[\w.-]+$/.test(file)) return;
  if (event.status === "download") console.log(`Loading ${file}${offline ? " from local cache" : ""}...`);
  if (event.status === "progress" && typeof event.progress === "number" && Number.isFinite(event.progress)) {
    const percent = Math.min(100, Math.max(0, Math.floor(event.progress)));
    const previous = progress.get(file) ?? -10;
    if (percent >= previous + 10 || (percent === 100 && previous !== 100)) { progress.set(file, percent); console.log(`${file}: ${percent}%`); }
  }
  if (event.status === "done") console.log(`${offline ? "Read cached" : "Ready"} ${file}.`);
  if (event.status === "ready") console.log("Model loaded. Running the local embedding check...");
} });
// First downloads can be slow. Runtime app requests remain offline; this setup CLI has a longer bound.
const started = Date.now();
const heartbeat = setInterval(() => console.log(`Still preparing locally... ${Math.floor((Date.now() - started) / 1000)} seconds elapsed.`), 30000);
const timer = setTimeout(() => { console.error("Model preparation timed out after 15 minutes. Check the connection and retry; incomplete weights are detected on the next run."); process.exit(1); }, 15 * 60000);
try {
  console.log(`${offline ? "Checking cached" : "Preparing quantized"} ${MINILM_SPEC.model} on CPU...`);
  if (!offline) {
    const status = await inspectModelFile();
    if (status.exists && !status.ready && await discardIncompleteModel()) console.log(`Removed incomplete/corrupt cached model (${status.bytes} bytes). Downloading a verified copy.`);
  }
  const vectors = await embeddings.embedDocuments(["Inventory stock and reorder reminders.", "Product features and customer guidelines."]);
  console.log(JSON.stringify({ ready: true, model: MINILM_SPEC.model, revision: MINILM_SPEC.revision, dimensions: vectors[0].length, dtype: MINILM_SPEC.dtype, cacheDirectory: EMBEDDING_CACHE_DIRECTORY, offline }, null, 2));
} catch (error) {
  console.error(error instanceof EmbeddingError ? error.message : "Embedding model preparation failed. Check internet access for the first download, disk/cache permissions, and the installed Transformers.js runtime. No Hunter/Groq key is needed.");
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  clearInterval(heartbeat);
  try { await embeddings.dispose(); } catch { /* Preserve the useful setup error above. */ }
}
