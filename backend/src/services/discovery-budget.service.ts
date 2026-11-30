import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
export type SearchDatabase = PrismaClient | Prisma.TransactionClient;
export class SearchBudgetError extends Error {}
export interface SearchBudgetLimits { monthly: number; daily: number; userDaily: number }
export function searchBudgetLimits(env: NodeJS.ProcessEnv = process.env): SearchBudgetLimits {
  function limit(name: string, fallback: number) {
    const value = env[name];
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 10000) throw new Error(`${name} must be an integer from 1 to 10000.`);
    return Number(value);
  }
  return { monthly: limit("HUNTER_MONTHLY_SEARCH_LIMIT", 20), daily: limit("HUNTER_DAILY_SEARCH_LIMIT", 5), userDaily: limit("HUNTER_USER_DAILY_SEARCH_LIMIT", 3) };
}
export async function discoveryBudget(database: SearchDatabase, ownerId: string, now: Date, limits: SearchBudgetLimits) {
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const nextDay = new Date(dayStart.getTime() + 86400000);
  const [monthlyUsed, dailyUsed, userDailyUsed] = await Promise.all([
    database.discoveryUsage.count({ where: { createdAt: { gte: monthStart, lt: nextMonth } } }),
    database.discoveryUsage.count({ where: { createdAt: { gte: dayStart, lt: nextDay } } }),
    database.discoveryUsage.count({ where: { ownerId, createdAt: { gte: dayStart, lt: nextDay } } }),
  ]);
  return { limits, monthlyUsed, dailyUsed, userDailyUsed, nextDay: nextDay.toISOString(), nextMonth: nextMonth.toISOString() };
}
export async function reserveDiscovery(database: SearchDatabase, ownerId: string, now: Date, limits: SearchBudgetLimits) {
  async function reserve(tx: Prisma.TransactionClient) {
    // All processes using this database reserve against one shared allowance.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(721845102)`;
    const budget = await discoveryBudget(tx, ownerId, now, limits);
    if (budget.monthlyUsed >= limits.monthly) throw new SearchBudgetError("The application's monthly company-search allowance is exhausted. Saved results remain available.");
    if (budget.dailyUsed >= limits.daily) throw new SearchBudgetError("The application's daily company-search allowance is exhausted. Try again tomorrow or use saved results.");
    if (budget.userDailyUsed >= limits.userDaily) throw new SearchBudgetError("Your daily company-search allowance is exhausted. Try again tomorrow or use saved results.");
    return tx.discoveryUsage.create({ data: { ownerId, status: "reserved", createdAt: now }, select: { id: true } });
  }
  return "$transaction" in database ? database.$transaction(reserve) : reserve(database);
}
