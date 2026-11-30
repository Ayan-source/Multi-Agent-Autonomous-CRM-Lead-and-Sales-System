import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid, type profileInput } from "../validators/crm.validation.ts";
export function createBusinessProfilesService(database: () => PrismaClient = getDatabase) {
  return {
    create(ownerId: string, data: ReturnType<typeof profileInput>) {
      return database().businessProfile.create({ data: { ...data, ownerId } });
    },
    findOwned(id: string, ownerId: string) {
      return isUuid(id) ? database().businessProfile.findFirst({ where: { id, ownerId } }) : null;
    },
  };
}
