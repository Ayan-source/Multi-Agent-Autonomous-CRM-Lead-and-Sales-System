import { Prisma } from "../generated/prisma/client.ts";
import { SCORE_VERSION } from "./scoring.service.ts";

/** Shared by overview totals and the qualified-lead drill-down. */
export function qualifiedLeadIdsQuery(ownerId: string) {
  return Prisma.sql`
SELECT DISTINCT q.lead_id FROM qualifications q JOIN leads l ON l.id = q.lead_id AND l.owner_id = q.owner_id
          JOIN icps i ON i.id = q.icp_id JOIN business_profiles p ON p.id = i.profile_id AND p.owner_id = q.owner_id
          LEFT JOIN companies c ON c.id = l.company_id LEFT JOIN review_items r ON r.qualification_id = q.id AND r.owner_id = q.owner_id
          WHERE q.owner_id = ${ownerId}::uuid AND p.selected_icp_id = q.icp_id AND q.rules_version = ${SCORE_VERSION}
            AND q.match_status <> 'excluded' AND (q.category = 'High Fit' OR r.status = 'approved')
            AND (NOT q.uncertain AND q.match_status <> 'uncertain' OR r.status = 'approved') AND coalesce(r.status, '') <> 'rejected'
            AND q.created_at >= l.updated_at AND q.created_at >= p.updated_at AND q.created_at >= coalesce(c.updated_at, l.updated_at)
            AND NOT EXISTS (SELECT 1 FROM qualifications newer WHERE newer.owner_id = q.owner_id AND newer.lead_id = q.lead_id AND newer.icp_id = q.icp_id AND (newer.created_at, newer.id) > (q.created_at, q.id))
            AND NOT EXISTS (SELECT 1 FROM suppressions s WHERE s.owner_id = q.owner_id AND s.email_hash = encode(sha256(convert_to(lower(btrim(l.email)), 'UTF8')), 'hex'))
  `;
}
