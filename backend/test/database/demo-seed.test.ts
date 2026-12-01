import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { seedDemo } from "../../src/services/demo-seed.service.ts";
test("demo seed is repeatable, owner scoped and preserves progress on reseed",async()=>{
  const database=await openTestDatabase();const suffix=randomUUID();
  const owner=await database.user.create({data:{email:`demo-seed-${suffix}@example.test`,passwordHash:"unusable"}});
  const other=await database.user.create({data:{email:`demo-other-${suffix}@example.test`,passwordHash:"unusable"}});
  try {
    const first=await seedDemo(database,owner.id);assert.equal(first.leadIds.length,3);
    await database.lead.update({where:{id:first.leadIds[0]},data:{stage:"contacted"}});
    const again=await seedDemo(database,owner.id);assert.deepEqual(again,first);
    assert.equal(await database.lead.count({where:{ownerId:owner.id}}),3);
    assert.equal(await database.knowledgeDocument.count({where:{ownerId:owner.id}}),2);
    assert.equal((await database.lead.findUniqueOrThrow({where:{id:first.leadIds[0]}})).stage,"contacted");
    const second=await seedDemo(database,other.id);assert.notEqual(second.profileId,first.profileId);
    assert.equal(await database.lead.count({where:{ownerId:other.id}}),3);
  } finally {await database.user.deleteMany({where:{id:{in:[owner.id,other.id]}}});await database.company.deleteMany({where:{domain:"northstar-demo.example.test",leads:{none:{}}}});await database.$disconnect();}
});
