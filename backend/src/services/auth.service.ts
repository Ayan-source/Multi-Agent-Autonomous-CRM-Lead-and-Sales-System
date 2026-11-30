import { getDatabase } from "../database.ts";
import { createUser, findUserForLogin } from "./users.service.ts";
import { hashPassword, verifyPassword } from "./passwords.service.ts";
import { createSession, deleteSession, findSessionUser } from "./sessions.service.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";

type User = { id: string; email: string };
export interface AuthStore {
  findUser(email: string): Promise<(User & { passwordHash: string }) | null>;
  createUser(email: string, password: string): Promise<User>;
  createSession(userId: string): Promise<{ token: string; expiresAt: Date }>;
  findSessionUser(token: unknown): Promise<User | null>;
  deleteSession(token: unknown): Promise<boolean>;
}
export function createDatabaseAuthStore(database: () => PrismaClient = getDatabase): AuthStore {
  return {
    findUser: email => findUserForLogin(database(), email),
    createUser: (email, password) => createUser(database(), email, password),
    createSession: id => createSession(database(), id),
    findSessionUser: token => findSessionUser(database(), token),
    deleteSession: token => deleteSession(database(), token),
  };
}
export const defaultAuthStore = createDatabaseAuthStore();
export class LoginBusyError extends Error {}
export function createAuthService(store: AuthStore) {
  let dummyHash: Promise<string> | undefined;
  let pendingHashes = 0;
  return {
    async register(email: string, password: string) {
      if (pendingHashes >= 2) throw new LoginBusyError();
      pendingHashes++;
      try { return await store.createUser(email, password); }
      finally { pendingHashes--; }
    },
    async login(email: string, password: string, previousToken?: string) {
      if (pendingHashes >= 2) throw new LoginBusyError();
      pendingHashes++;
      try {
        const user = await store.findUser(email);
        if (!user) dummyHash ??= hashPassword("Dummy password for timing only");
        const valid = await verifyPassword(password, user?.passwordHash ?? await dummyHash!);
        if (!user || !valid) return null;
        if (previousToken) await store.deleteSession(previousToken);
        const session = await store.createSession(user.id);
        return { user: { id: user.id, email: user.email }, session };
      } finally { pendingHashes--; }
    },
    logout: (token: string) => store.deleteSession(token),
  };
}
