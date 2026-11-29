import "./env.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";
import { loadDatabaseUrl } from "./database-config.ts";

let client: PrismaClient | undefined;

export function createDatabase(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    max: 5,
  });
  return new PrismaClient({ adapter });
}

export function getDatabase(): PrismaClient {
  client ??= createDatabase(loadDatabaseUrl(process.env));
  return client;
}
