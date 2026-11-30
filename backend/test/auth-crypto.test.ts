import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../src/services/passwords.service.ts";
import { normalizeUserEmail } from "../src/services/users.service.ts";
import { hashSessionToken } from "../src/services/sessions.service.ts";

test("password hashing and verification", async (t) => {
  const password = "Example passphrase 123!";
  const first = await hashPassword(password);
  const second = await hashPassword(password);

  await t.test("uses a fresh salted hash and checks passwords", async () => {
    assert.notEqual(first, second);
    assert.match(first, /^scrypt\$131072\$8\$1\$/);
    assert.equal(await verifyPassword(password, first), true);
    assert.equal(await verifyPassword("incorrect passphrase", first), false);
  });

  await t.test("rejects unsupported hashes and invalid input safely", async () => {
    assert.equal(await verifyPassword(password, "plain-text-password"), false);
    assert.equal(await verifyPassword(password, first.replace("131072", "1")), false);
    assert.equal(await verifyPassword(null, first), false);
    assert.equal(await verifyPassword(password, null), false);
    await assert.rejects(hashPassword("short"), /between 12 and 128/);
    await assert.rejects(hashPassword("x".repeat(129)), /between 12 and 128/);
  });
});

test("normalizes valid user email and rejects malformed email", () => {
  assert.equal(normalizeUserEmail("  Manager@Example.Test "), "manager@example.test");
  assert.throws(() => normalizeUserEmail("not-an-email"), /valid user email/);
});

test("session tokens are stored as SHA-256 digests", () => {
  assert.equal(
    hashSessionToken("token"),
    "3c469e9d6c5875d37a43f353d4f88e61fcf812c66eee3457465a40b0da4153e0",
  );
});
