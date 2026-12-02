import assert from "node:assert/strict";
import { test } from "node:test";
import { rankCampaignCandidates } from "../src/services/campaign-candidates.service.ts";
import { suppressionHash } from "../src/services/suppression.service.ts";
const icp = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Synthetic", unknowns: ["Intent"] };
const now = new Date("2026-12-02T00:00:00Z");
const lead = (id: string) => ({ id, stage: "new", email: `${id}@example.test`, updatedAt: now, retrievedAt: now as Date | null, activities: [] as unknown[], industry: "Retail" as string | null, country: "Pakistan" as string | null, jobTitle: "Owner" as string | null, company: { industry: "Retail", country: "Pakistan", headcount: "11-50" } });
test("campaign reuse ranks complete current evidence ahead of unknown or stale facts", () => {
  const rows = rankCampaignCandidates([
    { ...lead("unknown"), jobTitle: null },
    { ...lead("stale"), retrievedAt: new Date("2026-10-01") },
    lead("ready"),
  ], icp, new Set(), now);
  assert.deepEqual(rows.map(row => row.leadId), ["ready", "unknown", "stale"]);
  assert.equal(rows[0].ready, true);
  assert.equal(rows[1].uncertain, true);
  assert.equal(rows[1].ready, false);
  assert.equal(rows[2].stale, true);
});
test("campaign reuse excludes opt-outs, previous contacts, incompatible regions and non-new stages", () => {
  const rows = [lead("blocked"), { ...lead("contacted"), activities: [{}] }, { ...lead("wrong-region"), country: "France" }, { ...lead("old-stage"), stage: "opportunity" }, lead("eligible")];
  assert.deepEqual(rankCampaignCandidates(rows, icp, new Set([suppressionHash(rows[0].email)]), now).map(row => row.leadId), ["eligible"]);
});

test("manual leads without provider retrieval dates still expire using their saved fact timestamp",()=>{
  const [row]=rankCampaignCandidates([{...lead("manual"),retrievedAt:null,updatedAt:new Date("2026-10-01")}],icp,new Set(),now);
  assert.equal(row.stale,true);assert.equal(row.ready,false);
});
