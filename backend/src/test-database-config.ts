import { loadDatabaseUrl } from "./database-config.ts";

/** Only the dedicated Compose test service is a valid integration-test target. */
export function loadTestDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const value = env.TEST_DATABASE_URL;
  if (!value) {
    throw new Error("TEST_DATABASE_URL is required. Copy its example into backend/.env.");
  }
  const message = "TEST_DATABASE_URL must target salesgenie_test as salesgenie_test on 127.0.0.1:5434, without URL options.";
  let url: URL;
  try {
    url = new URL(loadDatabaseUrl({ DATABASE_URL: value }));
  } catch {
    throw new Error(message);
  }
  if (
    url.hostname !== "127.0.0.1" ||
    url.port !== "5434" ||
    url.pathname !== "/salesgenie_test" ||
    url.username !== "salesgenie_test" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new Error(message);
  }
  if (env.DATABASE_URL) {
    let development: URL;
    try {
      development = new URL(loadDatabaseUrl(env));
    } catch {
      throw new Error("DATABASE_URL is invalid. Test database isolation cannot be checked.");
    }
    if (
      ["127.0.0.1", "localhost", "[::1]"].includes(development.hostname) &&
      development.port === url.port &&
      decodeURIComponent(development.pathname) === url.pathname
    ) {
      throw new Error("Development and test database targets must be different.");
    }
  }
  return value;
}
