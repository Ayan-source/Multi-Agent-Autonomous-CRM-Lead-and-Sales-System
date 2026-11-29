import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

// Compiled entry points live one directory deeper in dist/src.
const envRelativePath = import.meta.url.endsWith("/dist/src/env.js") ? "../../.env" : "../.env";
const localEnvPath = fileURLToPath(new URL(envRelativePath, import.meta.url));

if (existsSync(localEnvPath)) {
  loadEnvFile(localEnvPath);
}
