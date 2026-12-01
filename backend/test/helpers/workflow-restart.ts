import { isUuid } from "../../src/validators/crm.validation.ts";
import { openTestDatabase } from "../../src/test-database.ts";
import { loadTestDatabaseUrl } from "../../src/test-database-config.ts";
import { createWorkflowCheckpointer } from "../../src/services/workflow-checkpoints.service.ts";
import { createWorkflowExecutor } from "../../src/services/workflow-executor.service.ts";

// Used only by the isolated database test to resume from a genuinely new Node process.
const runId = process.env.WORKFLOW_TEST_RUN_ID ?? "";
if (!isUuid(runId)) throw new Error("A test run ID is required.");
const database = await openTestDatabase();
const checkpointer = createWorkflowCheckpointer(loadTestDatabaseUrl(process.env));
try {
  const run = await database.workflowRun.findUniqueOrThrow({ where: { id: runId } });
  if (run.allowExternalResearch) throw new Error("This test helper cannot run external research.");
  const claimed = await createWorkflowExecutor(() => database, checkpointer).execute(runId);
  console.log(JSON.stringify({ claimed }));
} finally { await checkpointer.end(); await database.$disconnect(); }
