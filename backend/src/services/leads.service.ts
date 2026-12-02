import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid, type leadInput } from "../validators/crm.validation.ts";
const leadSelect = {
  id: true, email: true, contactName: true, country: true, industry: true, jobTitle: true,
  provider: true, confidence: true, verificationStatus: true, verifiedAt: true,
  retrievedAt: true, sourceEvidence: true, createdAt: true, updatedAt: true,
  company: { select: { id: true, name: true, domain: true, industry: true, country: true, headcount: true } },
} as const;
export function createLeadsService(database: () => PrismaClient = getDatabase) {
  return {
    async list(ownerId: string, take: number, skip: number) {
      const rows = await database().lead.findMany({ where: { ownerId }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: leadSelect });
      return { leads: rows.slice(0, take), nextOffset: rows.length > take ? skip + take : null };
    },
    find(ownerId: string, id: string) { return isUuid(id) ? database().lead.findFirst({ where: { id, ownerId }, select: leadSelect }) : null; },
    async remove(ownerId:string,id:string){
      if(!isUuid(id))return false;
      // Cascading foreign keys remove related CRM records. Owner-level opt-out hashes remain.
      return (await database().lead.deleteMany({where:{id,ownerId}})).count===1;
    },
    create(ownerId: string, data: ReturnType<typeof leadInput>) {
      return database().lead.create({ data: { ...data, email: data.email!, provider: "manual", ownerId }, select: leadSelect });
    },
    update(ownerId: string, id: string, data: ReturnType<typeof leadInput>) {
      // Supplying an email clears verification associated with the previous address.
      return database().lead.update({ where: { id, ownerId }, data: { ...data, ...(data.email === undefined ? {} : { verificationStatus: null, verifiedAt: null, confidence: null }) }, select: leadSelect });
    },
  };
}
