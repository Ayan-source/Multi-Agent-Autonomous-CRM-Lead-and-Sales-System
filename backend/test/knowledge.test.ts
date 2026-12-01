import assert from "node:assert/strict";
import { test } from "node:test";
import { knowledgeDocumentInput } from "../src/validators/knowledge.validation.ts";
import { knowledgeChunks, CHUNK_SIZE } from "../src/services/knowledge-chunks.service.ts";
import { knowledgeDemo } from "../src/fixtures/knowledge-demo.ts";

test("knowledge input normalizes line endings and rejects credentials, ownership and invalid text", () => {
  assert.equal(knowledgeDocumentInput({ sourceName: " Guide ", text: " A\r\nB " }).text, "A\nB");
  for (const input of [{ sourceName: "Guide", text: "" }, { sourceName: "Guide", text: "x".repeat(20001) }, { sourceName: "Guide", text: "A\u0000B" }, { sourceName: "Guide", text: "\ud800" }, { sourceName: "Guide", text: "Facts", ownerId: "injected" }, { sourceName: "Guide", text: "HUNTER_API_KEY=private-secret" }, { sourceName: "Guide", text: "-----BEGIN PRIVATE KEY-----" }]) assert.throws(() => knowledgeDocumentInput(input));
});

test("knowledge chunks are deterministic, bounded and point to exact source text", () => {
  const text = ("Product stock facts and reorder reminders. ".repeat(70) + "\n\nMore product facts. ".repeat(70)).trim();
  const chunks = knowledgeChunks("document-a", text);
  assert.ok(chunks.length > 1); assert.deepEqual(chunks, knowledgeChunks("document-a", text));
  assert.notEqual(chunks[0].id, knowledgeChunks("document-b", text)[0].id);
  assert.equal(chunks[0].startOffset, 0); assert.equal(chunks.at(-1)!.endOffset, text.length);
  for (const [index, chunk] of chunks.entries()) {
    assert.equal(chunk.position, index); assert.ok(chunk.text.length <= CHUNK_SIZE);
    assert.equal(chunk.text, text.slice(chunk.startOffset, chunk.endOffset));
    if (index) assert.ok(chunk.startOffset < chunks[index - 1].endOffset);
  }
});

test("chunk boundaries preserve Unicode surrogate pairs and source offsets", () => {
  const text = "a".repeat(999) + "😀".repeat(900) + "done";
  for (const chunk of knowledgeChunks("unicode", text)) {
    assert.equal(/[\uD800-\uDFFF]/u.test(chunk.text), false);
    assert.equal(chunk.text, text.slice(chunk.startOffset, chunk.endOffset));
  }
});

test("knowledge demo facts are explicitly synthetic, versioned and independent of contact datasets", () => {
  for (const document of knowledgeDemo) {
    assert.ok(document.text.startsWith("SYNTHETIC DEMO ONLY"));
    assert.equal(knowledgeDocumentInput(document).version, "demo-v1");
    assert.ok(document.sourceLocation.includes("knowledge-demo.ts"));
    assert.doesNotMatch(document.text, /@|api_key\s*=|password\s*=/i);
  }
});
