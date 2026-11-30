import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createSession, deleteSession, findSessionUser, hashSessionToken } from "../../src/services/sessions.service.ts";
import { seedManager, findUserForLogin } from "../../src/services/users.service.ts";
import { verifyPassword } from "../../src/services/passwords.service.ts";
import { openTestDatabase } from "../../src/test-database.ts";

test("user and session storage", async (t) => {
  const database = await openTestDatabase();
  const email = `auth-${randomUUID()}@example.test`;

  try {
    await t.test("stores an account and authenticates only before session expiry", async () => {
      const created = await seedManager(database, ` ${email.toUpperCase()} `, "manager passphrase 123!");
      assert.deepEqual(await seedManager(database, email, "replacement password 123!"), created);
      assert.equal(created.email, email);
      assert.equal("passwordHash" in created, false);

      const loginRecord = await findUserForLogin(database, email.toUpperCase());
      assert.ok(loginRecord);
      assert.equal(await verifyPassword("manager passphrase 123!", loginRecord.passwordHash), true);

      const start = new Date("2026-11-29T12:00:00.000Z");
      const session = await createSession(database, created.id, start);
      assert.match(session.token, /^[a-f0-9]{64}$/);
      assert.equal(session.expiresAt.getTime() - start.getTime(), 8 * 60 * 60 * 1000);

      const stored = await database.session.findUniqueOrThrow({
        where: { tokenHash: hashSessionToken(session.token) },
      });
      assert.notEqual(stored.tokenHash, session.token);
      assert.equal((await findSessionUser(database, session.token, start))?.id, created.id);
      assert.equal(await findSessionUser(database, "malformed"), null);
      assert.equal(await findSessionUser(database, session.token, session.expiresAt), null);
    });

    await t.test("deletes sessions idempotently and user deletion cascades", async () => {
      const user = await database.user.findUniqueOrThrow({ where: { email } });
      const active = await createSession(database, user.id);
      assert.equal(await deleteSession(database, active.token), true);
      assert.equal(await deleteSession(database, active.token), false);
      assert.equal(await findSessionUser(database, active.token), null);

      await database.user.delete({ where: { id: user.id } });
      assert.equal(await database.session.count({ where: { userId: user.id } }), 0);
    });
  } finally {
    await database.user.deleteMany({ where: { email } });
    await database.$disconnect();
  }
});
