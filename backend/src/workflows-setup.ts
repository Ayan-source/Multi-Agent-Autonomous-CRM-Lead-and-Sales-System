import "./env.ts";
import { loadDatabaseUrl } from "./database-config.ts";
import { createWorkflowCheckpointer, WORKFLOW_CHECKPOINT_SCHEMA } from "./services/workflow-checkpoints.service.ts";

let checkpointer: ReturnType<typeof createWorkflowCheckpointer> | undefined;
try {
  checkpointer = createWorkflowCheckpointer(loadDatabaseUrl(process.env));
  await checkpointer.setup();
  console.log(`Workflow checkpoint storage is ready in PostgreSQL schema ${WORKFLOW_CHECKPOINT_SCHEMA}.`);
} catch {
  console.error("Workflow checkpoint setup failed. Check the database container, connection and schema permissions.");
  process.exitCode = 1;
} finally { await checkpointer?.end(); }
