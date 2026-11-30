import assert from "node:assert/strict";
import { test } from "node:test";
import { isAllowedOrigin } from "../src/validators/origin.validation.ts";

test("default development setup accepts both exact local frontend addresses", () => {
  assert.equal(isAllowedOrigin("http://127.0.0.1:5173", {}), true);
  assert.equal(isAllowedOrigin("http://localhost:5173", {}), true);
  for (const origin of [undefined, "null", "http://localhost:5174", "http://localhost.evil.example:5173", "https://evil.example", "http://127.0.0.1:3000"]) {
    assert.equal(isAllowedOrigin(origin, {}), false);
  }
});

test("explicit origins and production do not gain a localhost allowance", () => {
  const env = { APP_ORIGIN: "https://sales.example.test", NODE_ENV: "production" };
  assert.equal(isAllowedOrigin("https://sales.example.test", env), true);
  assert.equal(isAllowedOrigin("http://localhost:5173", env), false);
  assert.equal(isAllowedOrigin("http://127.0.0.1:5173", env), false);
  assert.equal(isAllowedOrigin("http://localhost:5173", { APP_ORIGIN: "http://127.0.0.1:5173" }), false);
  assert.equal(isAllowedOrigin("http://localhost:5173", { NODE_ENV: "production" }), false);
});
