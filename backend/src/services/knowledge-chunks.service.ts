import { createHash } from "node:crypto";

export const CHUNK_VERSION = "characters-v1";
export const CHUNK_SIZE = 1000;
export const CHUNK_OVERLAP = 150;
export function knowledgeChunks(documentId: string, text: string) {
  const chunks: { id: string; position: number; text: string; startOffset: number; endOffset: number }[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + CHUNK_SIZE, text.length);
    if (end < text.length) {
      const paragraph = text.lastIndexOf("\n", end - 1);
      if (paragraph > start + CHUNK_SIZE / 2) end = paragraph + 1;
    }
    // Keep UTF-16 surrogate pairs intact while retaining exact source offsets.
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end])) end--;
    const passage = text.slice(start, end);
    if (passage.trim()) {
      const position = chunks.length;
      const id = createHash("sha256").update(JSON.stringify([CHUNK_VERSION, documentId, position, start, end, passage])).digest("hex");
      chunks.push({ id, position, text: passage, startOffset: start, endOffset: end });
    }
    if (end === text.length) break;
    start = end - CHUNK_OVERLAP;
    if (start > 0 && /[\uD800-\uDBFF]/.test(text[start - 1]) && /[\uDC00-\uDFFF]/.test(text[start])) start--;
  }
  return chunks;
}
