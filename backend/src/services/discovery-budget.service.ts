// Shared types for paid contact/verification allowances; Discover has no quota.
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
export type SearchDatabase = PrismaClient | Prisma.TransactionClient;
export class SearchBudgetError extends Error {}
export interface SearchBudgetLimits { monthly: number; daily: number; userDaily: number }
