import "./env.ts";
import { checkHunterAccount } from "./integrations/hunter-account.ts";

try {
  const status = await checkHunterAccount(process.env.HUNTER_API_KEY);
  console.log(JSON.stringify(status, null, 2));
  if (!status.authenticated) {
    console.error(status.httpStatus === 401 ? "Hunter rejected this key. Copy an active Hunter API key into backend/.env." : "Hunter did not accept the account request. Check the HTTP status.");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Hunter account check failed.");
  process.exitCode = 1;
}
