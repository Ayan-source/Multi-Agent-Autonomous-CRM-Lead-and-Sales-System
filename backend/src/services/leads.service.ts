import { getDatabase } from "../database.ts";
import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import type { LeadFilter } from "../validators/dashboard-filters.validation.ts";
import { qualifiedLeadIdsQuery } from "./qualified-leads-query.ts";
import { isUuid, type leadInput } from "../validators/crm.validation.ts";
const leadSelect = {
  id: true, email: true, contactName: true, country: true, industry: true, jobTitle: true,
  provider: true, confidence: true, verificationStatus: true, verifiedAt: true,
  retrievedAt: true, sourceEvidence: true, createdAt: true, updatedAt: true,
  company: { select: { id: true, name: true, domain: true, industry: true, country: true, headcount: true } },
} as const;
export function createLeadsService(database: () => PrismaClient = getDatabase) {
  return {
    async list(ownerId: string, take: number, skip: number, filter: LeadFilter = "all") {
      let where: Prisma.LeadWhereInput = { ownerId };
      if (filter === "contacted") where.activities = { some: { type: "simulated_contact" } };
      if (filter === "replied") where.responses = { some: { ownerId } };
      if (filter === "opportunities") where.opportunities = { some: { ownerId, status: "open", simulated: true } };
      if (filter === "qualified") {
        const ids = await database().$queryRaw<{ lead_id: string }[]>(Prisma.sql`SELECT fit.lead_id FROM (${qualifiedLeadIdsQuery(ownerId)}) fit JOIN leads l ON l.id = fit.lead_id WHERE l.owner_id = ${ownerId}::uuid ORDER BY l.created_at DESC, l.id DESC LIMIT ${take + 1} OFFSET ${skip}`);
        where = { ownerId, id: { in: ids.map(row => row.lead_id) } };
      }
      const rows = await database().lead.findMany({ where, take: take + 1, skip: filter === "qualified" ? 0 : skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: leadSelect });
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
