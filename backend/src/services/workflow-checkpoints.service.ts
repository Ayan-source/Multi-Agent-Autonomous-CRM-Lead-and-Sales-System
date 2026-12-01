import pg from "pg";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { loadDatabaseUrl } from "../database-config.ts";

// These adapter-owned tables are deliberately separate from Prisma's public CRM schema.
export const WORKFLOW_CHECKPOINT_SCHEMA = "salesgenie_graph";
export function createWorkflowCheckpointer(connectionString: string, schema = WORKFLOW_CHECKPOINT_SCHEMA) {
  loadDatabaseUrl({ DATABASE_URL: connectionString });
  if (!/^salesgenie_graph(?:_test_[a-z]+)?$/.test(schema)) throw new Error("Invalid workflow checkpoint schema.");
  const pool = new pg.Pool({ connectionString, max: 3, connectionTimeoutMillis: 5000, query_timeout: 15000 });
  return new PostgresSaver(pool, undefined, { schema });
}
