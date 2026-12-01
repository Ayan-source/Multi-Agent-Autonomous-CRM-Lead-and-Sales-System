import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { buildApp } from "../../src/app.ts";
import { knowledgeDemo } from "../../src/fixtures/knowledge-demo.ts";
import { knowledgeChunks } from "../../src/services/knowledge-chunks.service.ts";

test("knowledge sources/passages preserve profile ownership, versions and retry-safe ingestion", async () => {
  const database = await openTestDatabase(); const suffix = randomUUID();
  const emails = [`knowledge-${suffix}@example.test`, `knowledge-other-${suffix}@example.test`]; let actor = "";
  const token = "3".repeat(64);
  const store = { createUser: async () => { throw new Error("Not used"); }, findUser: async () => null, createSession: async () => { throw new Error("Not used"); }, deleteSession: async () => false, findSessionUser: async (value: unknown) => value === token ? { id: actor, email: emails[0] } : null };
  const server = buildApp(store, () => database).listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  const request = (path: string, method = "GET", body?: unknown) => fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable" } }); actor = owner.id;
    const facts = { description: "Synthetic product", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" };
    const profile = await database.businessProfile.create({ data: { ...facts, ownerId: owner.id } });
    const second = await database.businessProfile.create({ data: { ...facts, ownerId: owner.id } });
    const path = `/business-profiles/${profile.id}/knowledge-documents`; const input = { ...knowledgeDemo[0], text: knowledgeDemo[0].text.repeat(5) };
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await request(path, "POST", { ...input, ownerId: other.id })).status, 400);
    const created = await request(path, "POST", input); assert.equal(created.status, 200); const first = (await created.json()).document;
    assert.ok(first.chunks.length > 1); assert.equal(first.profileId, profile.id);
    assert.deepEqual(first.chunks.map((chunk: { id: string }) => chunk.id), knowledgeChunks(first.id, first.text).map(chunk => chunk.id));
    for (const chunk of first.chunks) assert.equal(chunk.text, first.text.slice(chunk.startOffset, chunk.endOffset));
    assert.equal((await (await request(path, "POST", input)).json()).document.id, first.id);
    const pair = await Promise.all([request(path, "POST", input), request(path, "POST", input)]);
    assert.equal((await pair[0].json()).document.id, first.id); assert.equal((await pair[1].json()).document.id, first.id);
    assert.equal(await database.knowledgeDocument.count({ where: { ownerId: owner.id, profileId: profile.id } }), 1);
    assert.equal(await database.knowledgeChunk.count({ where: { documentId: first.id } }), first.chunks.length);
    assert.equal((await request(path, "POST", { ...input, text: input.text + " Changed." })).status, 409);
    const versionTwo = (await (await request(path, "POST", { ...input, version: "demo-v2", text: "SYNTHETIC DEMO ONLY. Changed product facts." })).json()).document;
    assert.notEqual(versionTwo.id, first.id);
    const page = await (await request(path + "?limit=1")).json(); assert.equal(page.documents.length, 1); assert.equal(page.nextOffset, 1);
    assert.equal("text" in page.documents[0], false); assert.ok(page.documents[0]._count.chunks > 0);
    const separate = (await (await request(`/business-profiles/${second.id}/knowledge-documents`, "POST", input)).json()).document;
    assert.notEqual(separate.id, first.id); assert.equal((await (await request(`/business-profiles/${second.id}/knowledge-documents`)).json()).documents.length, 1);
    actor = other.id;
    assert.equal((await request(path)).status, 404); assert.equal((await request(path, "POST", input)).status, 404);
    assert.equal((await request(`/knowledge-documents/${first.id}`)).status, 404);
    assert.equal((await request(`/knowledge-documents/${first.id}`, "DELETE")).status, 404);
    actor = owner.id;
    assert.equal((await request(`/knowledge-documents/${first.id}`, "DELETE")).status, 204);
    assert.equal(await database.knowledgeChunk.count({ where: { documentId: first.id } }), 0);
    await database.businessProfile.delete({ where: { id: profile.id } });
    assert.equal(await database.knowledgeDocument.count({ where: { profileId: profile.id } }), 0);
    assert.equal(await database.knowledgeDocument.count({ where: { profileId: second.id } }), 1);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await database.user.deleteMany({ where: { email: { in: emails } } }); await database.$disconnect();
  }
});
