export const DRAFT_INTERRUPTED_AFTER_MS = 120_000;
export function generationInterrupted(draft: { status: string; createdAt: Date }, now = Date.now()) {
  return draft.status === "generating" && now - draft.createdAt.getTime() > DRAFT_INTERRUPTED_AFTER_MS;
}

/** Bound local retrieval as well as the separate model request. Never retry here. */
export async function boundedDraftRetrieval<T>(task: Promise<T>, timeoutMs = 45_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([task, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Product retrieval timed out.")), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}
