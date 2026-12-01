import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { buildApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { configuredGroqModel } from "./services/ai/groq.ts";
import { getDatabase } from "./database.ts";
import { loadDatabaseUrl } from "./database-config.ts";
import { createWorkflowCheckpointer } from "./services/workflow-checkpoints.service.ts";
import { createWorkflowExecutor, startWorkflowWorker } from "./services/workflow-executor.service.ts";

let port: number;
try {
  if (existsSync(".env")) {
    loadEnvFile(".env");
  }
  ({ port } = loadConfig(process.env));
} catch (error) {
  const message = error instanceof Error ? error.message : "Unknown configuration error.";
  console.error(`Configuration error: ${message}`);
  process.exit(1);
}

const model = configuredGroqModel();
const app = buildApp(undefined, undefined, model);
let checkpointer: ReturnType<typeof createWorkflowCheckpointer> | undefined;
let worker: ReturnType<typeof startWorkflowWorker> | undefined;
if (process.env.DATABASE_URL) {
  checkpointer = createWorkflowCheckpointer(loadDatabaseUrl(process.env));
  worker = startWorkflowWorker(getDatabase, createWorkflowExecutor(getDatabase, checkpointer, { model }));
}

const server = app.listen(port, "127.0.0.1", () => {
  console.log(`SalesGenie API listening at http://127.0.0.1:${port}`);
});

server.on("error", (error) => {
  console.error("Unable to start SalesGenie API:", error);
  process.exitCode = 1;
});

let closing = false;
async function close() {
  if (closing) return; closing = true;
  server.close();
  await worker?.stop(); await checkpointer?.end();
  await getDatabase().$disconnect();
}
process.once("SIGINT", () => void close());
process.once("SIGTERM", () => void close());
