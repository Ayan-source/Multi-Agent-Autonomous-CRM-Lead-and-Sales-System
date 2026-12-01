import assert from "node:assert/strict";
import { test } from "node:test";
import { Embeddings } from "@langchain/core/embeddings";
import { createHash } from "node:crypto";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { EmbeddingError, embeddingModelKey, inspectModelFile, LocalMiniLmEmbeddings, MINILM_SPEC, validatedVector } from "../src/services/ai/embeddings.ts";

const vector = () => [1, ...Array<number>(383).fill(0)];
test("model cache checks distinguish missing, interrupted, corrupted and complete downloads", async () => {
  const directory = await mkdtemp(join(tmpdir(), "salesgenie-model-check-")); const path = join(directory, "fixture.onnx");
  const complete = "known-test-model"; const expected = { bytes: Buffer.byteLength(complete), sha256: createHash("sha256").update(complete).digest("hex") };
  try {
    assert.equal((await inspectModelFile(path, expected)).exists, false);
    await writeFile(path, "partial"); assert.equal((await inspectModelFile(path, expected)).ready, false);
    await writeFile(path, "x".repeat(expected.bytes)); assert.equal((await inspectModelFile(path, expected)).ready, false);
    await writeFile(path, complete); assert.equal((await inspectModelFile(path, expected)).ready, true);
  } finally { await unlink(path).catch(() => {}); await rmdir(directory); }
});
test("local MiniLM is LangChain-compatible, lazy, revision-pinned and offline by default", async () => {
  let loads = 0; const inputs: string[][] = [];
  const embeddings = new LocalMiniLmEmbeddings({ pipelineFactory: async options => {
    loads++; assert.equal(options.allowDownload, false); assert.ok(options.cacheDirectory.includes(".cache"));
    return { embed: async texts => { inputs.push(texts); return texts.map(vector); }, dispose: async () => {} };
  } });
  assert.ok(embeddings instanceof Embeddings); assert.equal(loads, 0);
  assert.deepEqual(await embeddings.embedDocuments([]), []); assert.equal(loads, 0);
  const docs = await embeddings.embedDocuments(["Product facts", "Other facts"]);
  const query = await embeddings.embedQuery("Product question");
  assert.equal(loads, 1); assert.equal(docs[0].length, 384); assert.deepEqual(docs[0], query);
  assert.deepEqual(inputs, [["Product facts", "Other facts"], ["Product question"]]);
  assert.match(embeddings.spec.revision, /^[a-f0-9]{40}$/); await embeddings.dispose();
});

test("embedding validation rejects wrong dimensions, nonfinite values and nonunit/zero output", () => {
  for (const value of [[], [1, 2], Array(384).fill(0), Array(384).fill(1), [NaN, ...Array(383).fill(0)], [Infinity, ...Array(383).fill(0)]]) assert.throws(() => validatedVector(value), EmbeddingError);
  assert.equal(validatedVector(vector()).length, 384);
  assert.equal(embeddingModelKey(MINILM_SPEC), embeddingModelKey({ ...MINILM_SPEC }));
  assert.notEqual(embeddingModelKey(MINILM_SPEC), embeddingModelKey({ ...MINILM_SPEC, revision: "different-test-revision" }));
  assert.throws(() => embeddingModelKey({ ...MINILM_SPEC, dimensions: 768 }), EmbeddingError);
});

test("local embedding errors are sanitized, invalid batches write no output, and retries are explicit", async () => {
  let loads = 0;
  const embeddings = new LocalMiniLmEmbeddings({ pipelineFactory: async () => {
    loads++; if (loads === 1) throw new Error("private-secret");
    return { embed: async texts => texts.map(vector), dispose: async () => {} };
  } });
  await assert.rejects(embeddings.embedQuery("Facts"), error => { assert.ok(error instanceof EmbeddingError); assert.doesNotMatch(error.message, /private-secret/); return true; });
  assert.equal(loads, 1); assert.equal((await embeddings.embedQuery("Facts"))[0], 1); assert.equal(loads, 2);
  await assert.rejects(embeddings.embedQuery(""));
  await assert.rejects(embeddings.embedDocuments(Array(33).fill("Facts")));
  const bad = new LocalMiniLmEmbeddings({ pipelineFactory: async () => ({ embed: async () => [[1, 2]], dispose: async () => {} }) });
  await assert.rejects(bad.embedQuery("Facts"), EmbeddingError);
  await embeddings.dispose(); await bad.dispose();
});

test("local embedding execution is serialized while one pipeline is reused", async () => {
  let release!: () => void; let start!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }); const started = new Promise<void>(resolve => { start = resolve; });
  let active = 0; let maximum = 0; let loads = 0;
  const embeddings = new LocalMiniLmEmbeddings({ pipelineFactory: async () => { loads++; return {
    embed: async texts => { active++; maximum = Math.max(maximum, active); start(); await gate; active--; return texts.map(vector); }, dispose: async () => {},
  }; } });
  const first = embeddings.embedQuery("First"); await started; const second = embeddings.embedQuery("Second");
  release(); await Promise.all([first, second]); assert.equal(maximum, 1); assert.equal(loads, 1); await embeddings.dispose();
});
