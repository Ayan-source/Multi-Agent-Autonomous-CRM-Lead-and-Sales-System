import type { PrismaClient } from "../generated/prisma/client.ts";
import { hashPassword } from "./passwords.service.ts";

export function normalizeUserEmail(email: string): string {
  if (typeof email !== "string") {
    throw new Error("A valid user email is required.");
  }
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error("A valid user email is required.");
  }
  return normalized;
}

export async function createUser(database: PrismaClient, email: string, password: string) {
  const normalizedEmail = normalizeUserEmail(email);
  const passwordHash = await hashPassword(password);
  return database.user.create({
    data: { email: normalizedEmail, passwordHash },
    select: { id: true, email: true },
  });
}

export async function seedManager(database: PrismaClient, email: string, password: string) {
  const normalized = normalizeUserEmail(email);
  const existing = await database.user.findUnique({ where: { email: normalized }, select: { id: true, email: true } });
  if (existing) return existing;
  const passwordHash = await hashPassword(password);
  return database.user.upsert({
    where: { email: normalized }, update: {}, create: { email: normalized, passwordHash },
    select: { id: true, email: true },
  });
}

/** Internal authentication lookup. Its hash must stay inside the backend. */
export function findUserForLogin(database: PrismaClient, email: string) {
  return database.user.findUnique({
    where: { email: normalizeUserEmail(email) },
    select: { id: true, email: true, passwordHash: true },
  });
}
