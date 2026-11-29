import "./src/env.ts";
import { defineConfig } from "prisma/config";
import { loadTestDatabaseUrl } from "./src/test-database-config.ts";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: loadTestDatabaseUrl(process.env) },
});
