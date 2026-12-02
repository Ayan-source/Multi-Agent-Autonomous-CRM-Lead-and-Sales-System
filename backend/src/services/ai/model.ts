export interface TextModel {
  readonly version: string;
  generate(prompt: string, signal: AbortSignal): Promise<string>;
}
export class ModelError extends Error {
  readonly code: "model_unavailable" | "model_rate_limited" | "model_timeout";
  constructor(message = "Model is unavailable. Set GROQ_API_KEY and GROQ_MODEL in backend/.env, then restart the backend.", code: ModelError["code"] = "model_unavailable") { super(message); this.code = code; }
}
export async function callModel(model: TextModel, prompt: string, timeoutMs = 20000): Promise<string> {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000 || prompt.length > 24000 || !model.version || model.version.length > 200) throw new ModelError("Invalid model configuration.");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      Promise.resolve().then(() => model.generate(prompt, controller.signal)),
      new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new ModelError("Model request timed out.", "model_timeout")); }, timeoutMs); }),
    ]);
    if (typeof result !== "string" || result.length > 16000 || !result.trim()) throw new ModelError("Model returned an empty or oversized result.");
    return result;
  } catch (error) {
    if (error instanceof ModelError) throw error;
    throw new ModelError("Model request failed. Try again later.");
  } finally { clearTimeout(timer); }
}
