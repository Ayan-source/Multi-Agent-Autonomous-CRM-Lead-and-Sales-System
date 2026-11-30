import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid, type profileInput } from "../validators/crm.validation.ts";
export function createBusinessProfilesService(database: () => PrismaClient = getDatabase) {
  return {
    async listOwned(ownerId: string, take: number, skip: number) {
      const rows = await database().businessProfile.findMany({
        where: { ownerId }, take: take + 1, skip,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      return { profiles: rows.slice(0, take), nextOffset: rows.length > take ? skip + take : null };
    },
    create(ownerId: string, data: ReturnType<typeof profileInput>) {
      return database().businessProfile.create({ data: { ...data, ownerId } });
    },
    findOwned(id: string, ownerId: string) {
      return isUuid(id) ? database().businessProfile.findFirst({ where: { id, ownerId } }) : null;
    },
    updateOwned(id: string, ownerId: string, data: ReturnType<typeof profileInput>) {
      return database().businessProfile.update({
        where: { id, ownerId }, data: { ...data, selectedIcpId: null },
      });
    },
    async deleteOwned(id: string, ownerId: string) {
      const result = await database().businessProfile.deleteMany({ where: { id, ownerId } });
      return result.count > 0;
    },
  };
}
