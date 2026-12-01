import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { buildApp } from "../src/app.ts";
test("API responses prevent caching and sniffing, and reject unauthenticated or cross-origin writes", async()=>{
  const token="9".repeat(64);
  const server=buildApp({createUser:async()=>{throw new Error("not called");},findUser:async()=>null,createSession:async()=>{throw new Error("not called");},deleteSession:async()=>false,findSessionUser:async value=>value===token?{id:"00000000-0000-4000-a000-000000000001",email:"security@example.test"}:null}).listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  const base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for(const path of ["/health","/api/leads","/unknown"]) {
      const result=await fetch(base+path);
      assert.equal(result.headers.get("cache-control"),"no-store");assert.equal(result.headers.get("x-powered-by"),null);
      assert.equal(result.headers.get("x-content-type-options"),"nosniff");assert.equal(result.headers.get("x-frame-options"),"DENY");
    }
    assert.equal((await fetch(base+"/api/leads",{method:"POST",headers:{Origin:"http://127.0.0.1:5173","Content-Type":"application/json"},body:'{"email":"synthetic@example.test"}'})).status,401);
    assert.equal((await fetch(base+"/api/leads",{method:"POST",headers:{Cookie:`salesgenie_session=${token}`,Origin:"https://untrusted.example","Content-Type":"application/json"},body:"{}"})).status,403);
    assert.equal((await fetch(base+"/api/auth/me",{headers:{Cookie:`salesgenie_session=${token}; salesgenie_session=${token}`}})).status,401);
  } finally {await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
