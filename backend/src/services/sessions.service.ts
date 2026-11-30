import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.ts";

export const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isSessionToken(token: unknown): token is string {
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
}

function checkedTime(now: Date): Date {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new Error("A valid session timestamp is required.");
  }
  return now;
}

export async function createSession(database: PrismaClient, userId: string, now = new Date()) {
  const createdAt = checkedTime(now);
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(createdAt.getTime() + SESSION_LIFETIME_MS);
  await database.session.create({
    data: { userId, tokenHash: hashSessionToken(token), createdAt, expiresAt },
  });
  return { token, expiresAt };
}

export async function findSessionUser(database: PrismaClient, token: unknown, now = new Date()) {
  if (!isSessionToken(token)) return null;
  const session = await database.session.findFirst({
    where: { tokenHash: hashSessionToken(token), expiresAt: { gt: checkedTime(now) } },
    select: { user: { select: { id: true, email: true } } },
  });
  return session?.user ?? null;
}

export async function deleteSession(database: PrismaClient, token: unknown): Promise<boolean> {
  if (!isSessionToken(token)) return false;
  const result = await database.session.deleteMany({
    where: { tokenHash: hashSessionToken(token) },
  });
  return result.count > 0;
}
