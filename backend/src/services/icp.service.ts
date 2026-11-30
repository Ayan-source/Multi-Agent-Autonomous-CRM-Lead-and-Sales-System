import { getDatabase } from "../database.ts";
import type { BusinessProfile, PrismaClient } from "../generated/prisma/client.ts";
import { generateIcp } from "./ai/icp.ts";
import { ModelError, type TextModel } from "./ai/model.ts";
export class GenerationBusyError extends Error {}
export function createIcpService(database: () => PrismaClient = getDatabase, model?: TextModel) {
  const pending = new Set<string>();
  return {
    async generate(profile: BusinessProfile) {
      if (!model) throw new ModelError();
      if (pending.has(profile.id) || pending.size >= 2) throw new GenerationBusyError();
      pending.add(profile.id);
      try {
        const generated = await generateIcp({ description: profile.description, targetIndustries: profile.targetIndustries, regions: profile.regions, companySize: profile.companySize, notes: profile.notes }, model);
        return await database().icp.create({ data: { profileId: profile.id, ...generated, content: { ...generated.content } } });
      } finally { pending.delete(profile.id); }
    },
    async list(profile: BusinessProfile) {
      const icps = await database().icp.findMany({ where: { profileId: profile.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 });
      return { icps, selectedIcpId: profile.selectedIcpId };
    },
    async select(profileId: string, icpId: string) {
      const icp = await database().icp.findFirst({ where: { id: icpId, profileId } });
      if (!icp) return null;
      await database().businessProfile.update({ where: { id: profileId }, data: { selectedIcpId: icpId } });
      return { selectedIcpId: icpId };
    },
  };
}
