import type { Prisma } from "../generated/prisma/client.ts";
import { SearchBudgetError, type SearchDatabase, type SearchBudgetLimits } from "./discovery-budget.service.ts";

export type HunterTool = "contacts" | "verification";
export async function inTransaction<T>(database: SearchDatabase, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return "$transaction" in database ? database.$transaction(work) : work(database);
}
export function hunterToolLimits(kind: HunterTool, env: NodeJS.ProcessEnv = process.env): SearchBudgetLimits {
  const prefix = kind === "contacts" ? "HUNTER_CONTACT" : "HUNTER_VERIFICATION";
  function read(suffix: string, fallback: number) {
    const raw = env[`${prefix}_${suffix}_LIMIT`];
    if (raw === undefined) return fallback;
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 10000) throw new Error(`${prefix}_${suffix}_LIMIT must be an integer from 1 to 10000.`);
    return Number(raw);
  }
  return { monthly: read("MONTHLY", 10), daily: read("DAILY", 3), userDaily: read("USER_DAILY", 2) };
}
export async function hunterToolBudget(database: SearchDatabase, ownerId: string, kind: HunterTool, now: Date, limits: SearchBudgetLimits) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextDay = new Date(start.getTime() + 86400000);
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const [monthlyUsed, dailyUsed, userDailyUsed] = await Promise.all([
    database.hunterToolUsage.count({ where: { kind, createdAt: { gte: month, lt: nextMonth } } }),
    database.hunterToolUsage.count({ where: { kind, createdAt: { gte: start, lt: nextDay } } }),
    database.hunterToolUsage.count({ where: { kind, ownerId, createdAt: { gte: start, lt: nextDay } } }),
  ]);
  return { limits, monthlyUsed, dailyUsed, userDailyUsed, nextDay: nextDay.toISOString(), nextMonth: nextMonth.toISOString() };
}
export async function reserveHunterTool(database: SearchDatabase, ownerId: string, kind: HunterTool, now: Date, limits: SearchBudgetLimits) {
  return inTransaction(database, async tx => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(721845103)`;
    const budget = await hunterToolBudget(tx, ownerId, kind, now, limits);
    const label = kind === "contacts" ? "contact lookup" : "email verification";
    if (budget.monthlyUsed >= limits.monthly) throw new SearchBudgetError(`The application's monthly ${label} allowance is exhausted. Saved results remain available.`);
    if (budget.dailyUsed >= limits.daily) throw new SearchBudgetError(`The application's daily ${label} allowance is exhausted. Use saved results or try again tomorrow.`);
    if (budget.userDailyUsed >= limits.userDaily) throw new SearchBudgetError(`Your daily ${label} allowance is exhausted. Use saved results or try again tomorrow.`);
    return tx.hunterToolUsage.create({ data: { kind, ownerId, createdAt: now } });
  });
}
