import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { buildApp } from "../../src/app.ts";
import { createKnowledgeDocumentsService } from "../../src/services/knowledge-documents.service.ts";
import { knowledgeDocumentInput } from "../../src/validators/knowledge.validation.ts";
import { MINILM_SPEC, type KnowledgeEmbeddings } from "../../src/services/ai/embeddings.ts";

test("vector ingestion validates batches, isolates owners/models, and reuses existing vectors", async () => {
  const database = await openTestDatabase(); const suffix = randomUUID();
  const emails = [`index-${suffix}@example.test`, `index-other-${suffix}@example.test`]; let actor = "";
  let calls = 0; let failureAt = 0; let revision = "test-v1"; let gate: Promise<void> | null = null; let entered: (() => void) | null = null;
  const provider = (): KnowledgeEmbeddings => ({ spec: { ...MINILM_SPEC, model: "synthetic-test-embedding", runtime: "test-only", revision },
    embedDocuments: async texts => { calls++; const wait = gate; entered?.(); if (wait) await wait; return texts.map(() => calls === failureAt ? [1, 2] : [1, ...Array<number>(383).fill(0)]); },
    embedQuery: async () => { throw new Error("Not used in ingestion tests"); },
  });
  const token = "4".repeat(64);
  const store = { createUser: async () => { throw new Error("Not used"); }, findUser: async () => null, createSession: async () => { throw new Error("Not used"); }, deleteSession: async () => false, findSessionUser: async (value: unknown) => value === token ? { id: actor, email: emails[0] } : null };
  const server = buildApp(store, () => database, undefined, undefined, undefined, undefined, undefined, undefined, undefined, provider).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  const request = (path: string, method = "GET", body?: unknown) => fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const documents = createKnowledgeDocumentsService(() => database);
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable" } }); actor = owner.id;
    const profile = await database.businessProfile.create({ data: { ownerId: owner.id, description: "Synthetic product", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" } });
    const makeDocument = (sourceName: string, text = "Synthetic inventory facts and reorder reminders. ".repeat(40)) => documents.create(owner.id, profile.id, knowledgeDocumentInput({ sourceName, text }));
    const document = await makeDocument("First source"); const path = `/knowledge-documents/${document.id}/index`;
    assert.equal((await fetch(base + path)).status, 401);
    const status = (await (await request(path)).json()).index; assert.equal(status.indexedChunks, 0); assert.equal(calls, 0);
    assert.equal((await request(path, "POST", { ownerId: other.id })).status, 400);
    const response = await request(path, "POST", {}); assert.equal(response.status, 200); const first = (await response.json()).index;
    assert.equal(first.written, document.chunks.length); assert.equal(first.indexedChunks, document.chunks.length); assert.equal(calls, 1);
    const rows = await database.$queryRaw<Array<{ dimensions: number; model: string; revision: string }>>`SELECT vector_dims(embedding) AS dimensions, model, revision FROM knowledge_embeddings WHERE chunk_id IN (SELECT id FROM knowledge_chunks WHERE document_id = ${document.id}::uuid)`;
    assert.equal(rows.length, document.chunks.length); assert.ok(rows.every(row => row.dimensions === 384 && row.model === "synthetic-test-embedding" && row.revision === "test-v1"));
    const repeat = (await (await request(path, "POST", {})).json()).index; assert.equal(repeat.written, 0); assert.equal(calls, 1);
    actor = other.id; assert.equal((await request(path)).status, 404); assert.equal((await request(path, "POST", {})).status, 404); assert.equal(calls, 1); actor = owner.id;
    const concurrent = await makeDocument("Concurrent source");
    const pair = await Promise.all([request(`/knowledge-documents/${concurrent.id}/index`, "POST", {}), request(`/knowledge-documents/${concurrent.id}/index`, "POST", {})]);
    assert.equal(pair[0].status, 200); assert.equal(pair[1].status, 200); assert.equal(calls, 2);
    assert.equal(await database.knowledgeEmbedding.count({ where: { chunk: { documentId: concurrent.id } } }), concurrent.chunks.length);
    revision = "test-v2";
    assert.equal((await (await request(path)).json()).index.indexedChunks, 0);
    assert.equal((await (await request(path, "POST", {})).json()).index.written, document.chunks.length);
    assert.equal(await database.knowledgeEmbedding.count({ where: { chunk: { documentId: document.id } } }), document.chunks.length * 2);
    const large = await makeDocument("Batch validation", "Synthetic stock facts. ".repeat(700));
    assert.ok(large.chunks.length > 8); failureAt = calls + 2;
    const bad = await request(`/knowledge-documents/${large.id}/index`, "POST", {}); assert.equal(bad.status, 503);
    assert.equal(await database.knowledgeEmbedding.count({ where: { chunk: { documentId: large.id } } }), 0);
    failureAt = 0;
    assert.equal((await request(`/knowledge-documents/${large.id}/index`, "POST", {})).status, 200);
    assert.equal(await database.knowledgeEmbedding.count({ where: { chunk: { documentId: large.id } } }), large.chunks.length);
    const removed = await makeDocument("Removed during computation"); let release!: () => void;
    gate = new Promise<void>(resolve => { release = resolve; }); const started = new Promise<void>(resolve => { entered = resolve; });
    const indexing = request(`/knowledge-documents/${removed.id}/index`, "POST", {}); await started;
    try { assert.equal((await request(`/knowledge-documents/${removed.id}`, "DELETE")).status, 204); }
    finally { release(); }
    assert.equal((await indexing).status, 404); gate = null; entered = null;
    assert.equal((await request(`/knowledge-documents/${document.id}`, "DELETE")).status, 204);
    assert.equal(await database.knowledgeEmbedding.count({ where: { chunkId: { in: document.chunks.map(chunk => chunk.id) } } }), 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await database.user.deleteMany({ where: { email: { in: emails } } }); await database.$disconnect();
  }
});
