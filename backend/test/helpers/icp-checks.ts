import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { buildApp } from "../../src/app.ts";
import type { AuthStore } from "../../src/services/auth.service.ts";
import type { TextModel } from "../../src/services/ai/model.ts";

/** Runs only against explicit test fixtures; caller owns connection/transaction cleanup. */
export async function checkIcpHttp(database: PrismaClient) {
  const emails = [`icp-owner-${randomUUID()}@example.test`, `icp-other-${randomUUID()}@example.test`];
  const servers: Server[] = [];
  let actor = "";
  const token = "c".repeat(64);
  const store: AuthStore = {
    createUser: async () => { throw new Error("Not used by these checks"); },
    findUser: async () => null,
    createSession: async () => { throw new Error("Not used by these checks"); },
    findSessionUser: async value => value === token ? { id: actor, email: "fixture@example.test" } : null,
    deleteSession: async () => false,
  };
  const facts = { description: "Synthetic inventory product", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", notes: null };
  const content = { targetIndustries: facts.targetIndustries, regions: facts.regions, companySize: facts.companySize, jobRoles: ["Owner"], rationale: "Retail is the supplied target.", unknowns: ["Buying intent is unknown."] };
  type Mode = "valid" | "invalid" | "unsupported" | "failure" | "pending";
  let mode: Mode = "valid";
  let unblock: (value: string) => void = () => {};
  let started: () => void = () => {};
  const model: TextModel = { version: "fixture-model-v1", async generate() {
    if (mode === "failure") throw new Error("secret-provider-detail");
    if (mode === "invalid") return "not-json";
    if (mode === "unsupported") return JSON.stringify({ ...content, regions: ["Invented region"] });
    if (mode === "pending") return new Promise<string>(resolve => { unblock = resolve; started(); });
    return JSON.stringify(content);
  } };
  async function start(configured?: TextModel) {
    const server = buildApp(store, () => database, configured).listen(0, "127.0.0.1");
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  }
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable-fixture-hash" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable-fixture-hash" } });
    actor = owner.id;
    const profile = await database.businessProfile.create({ data: { ...facts, ownerId: owner.id } });
    const secondProfile = await database.businessProfile.create({ data: { ...facts, ownerId: owner.id } });
    const foreignIcp = await database.icp.create({ data: { profileId: secondProfile.id, content, promptVersion: "test", modelVersion: "test" } });
    const base = await start(model);
    const path = `/business-profiles/${profile.id}`;
    const request = (suffix: string, method = "GET", body?: unknown, server = base) => fetch(server + suffix, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const firstResponse = await request(path + "/icps", "POST", {});
    assert.equal(firstResponse.status, 201);
    const first = (await firstResponse.json()).icp;
    assert.equal(first.modelVersion, model.version); assert.equal(first.promptVersion, "icp-v1");
    assert.deepEqual(first.content, content);
    const secondResponse = await request(path + "/icps", "POST", {});
    assert.equal(secondResponse.status, 201);
    const second = (await secondResponse.json()).icp;
    const versions = (await (await request(path + "/icps")).json()).icps;
    const expected = [first, second].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    assert.deepEqual(versions.map((row: { id: string }) => row.id), expected.map(row => row.id));
    assert.equal((await request(path + "/selected-icp", "PATCH", { icpId: first.id })).status, 200);
    assert.equal((await (await request(path + "/icps")).json()).selectedIcpId, first.id);
    assert.equal((await request(path + "/selected-icp", "PATCH", { icpId: foreignIcp.id })).status, 404);
    assert.equal((await request(path + "/selected-icp", "PATCH", { icpId: "invalid" })).status, 400);
    actor = other.id;
    assert.equal((await request(path + "/icps")).status, 404);
    assert.equal((await request(path + "/icps", "POST", {})).status, 404);
    assert.equal((await request(path + "/selected-icp", "PATCH", { icpId: first.id })).status, 404);
    actor = owner.id;
    for (const failure of ["invalid", "unsupported", "failure"] as const) {
      mode = failure;
      const response = await request(path + "/icps", "POST", {});
      assert.equal(response.status, failure === "failure" ? 503 : 400);
      assert.ok(!(await response.text()).includes("secret-provider-detail"));
      assert.equal(await database.icp.count({ where: { profileId: profile.id } }), 2);
    }
    const disabled = await start();
    assert.equal((await request(path + "/icps", "POST", {}, disabled)).status, 503);
    assert.equal(await database.icp.count({ where: { profileId: profile.id } }), 2);
    mode = "pending";
    const modelStarted = new Promise<void>(resolve => { started = resolve; });
    const pending = request(path + "/icps", "POST", {});
    await modelStarted;
    try { assert.equal((await request(path + "/icps", "POST", {})).status, 429); }
    finally { unblock(JSON.stringify(content)); }
    assert.equal((await pending).status, 201);
    assert.equal(await database.icp.count({ where: { profileId: profile.id } }), 3);
    assert.equal((await (await request(path + "/icps")).json()).selectedIcpId, first.id);
  } finally {
    unblock(JSON.stringify(content));
    await Promise.all(servers.map(server => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))));
    await database.user.deleteMany({ where: { email: { in: emails } } });
  }
}
