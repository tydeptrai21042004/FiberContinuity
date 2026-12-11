import assert from 'node:assert/strict';
import {test} from 'node:test';
import {handleRelay,memoryStore,redisStore,TTL_SECONDS} from '../server/syncRelay.mjs';
import {createHash} from 'node:crypto';
const p=await import(process.env.FC_SYNC_PROTOCOL);
const view=()=>({observedAt:new Date().toISOString(),address:'ckt1sample',capacityCKB:'125.00000000',balanceObservedAt:new Date().toISOString(),balanceState:'fresh',node:{id:'test-node',capturedAt:new Date().toISOString(),running:true,channels:0,payments:null,invoices:null}});
const setup=async(store=memoryStore())=>{const s=p.newPrimary(),call=(action,token,extra={})=>handleRelay({action,id:s.id,token,...extra},store);assert.equal((await call('create',s.writeToken,{readHash:await p.readHash(s)})).status,201);return{s,call};};
test('invite keeps encryption key and read token in URL fragment, excludes write token',()=>{const s=p.newPrimary(),url=p.invitation(s,'https://wallet.example/');assert.equal(new URL(url).search,'');assert(!url.includes(s.writeToken));assert.deepEqual(p.parseInvitation(url),{id:s.id,readToken:s.readToken,key:s.key});});
test('invalid pairing link is rejected',()=>assert.throws(()=>p.parseInvitation('wrong')));
test('crypto roundtrip with minimal projection and no private fields',async()=>{const s=p.newPrimary(),v=view(),e=await p.seal(s,1,{...v,privateKey:'secret',node:{...v.node,privateKey:'secret'}});assert.deepEqual(await p.openEnvelope(s,e,0),v);assert(!JSON.stringify(e).includes('secret'));});
test('fresh snapshots preserve decimal precision',async()=>{const s=p.newPrimary(),v={...view(),capacityCKB:'12345678901234567890.12345678'};assert.equal((await p.openEnvelope(s,await p.seal(s,1,v),0)).capacityCKB,v.capacityCKB);});
test('wrong key is rejected',async()=>{const s=p.newPrimary();await assert.rejects(p.openEnvelope({...s,key:p.newPrimary().key},await p.seal(s,1,view()),0));});
test('ciphertext mutation is rejected',async()=>{const s=p.newPrimary(),e=await p.seal(s,1,view());e.data=(e.data[0]==='A'?'B':'A')+e.data.slice(1);await assert.rejects(p.openEnvelope(s,e,0));});
test('sequence tampering fails authentication',async()=>{const s=p.newPrimary(),e=await p.seal(s,1,view());await assert.rejects(p.openEnvelope(s,{...e,seq:2},0));});
test('cross-session replay is rejected',async()=>{const s=p.newPrimary(),e=await p.seal(s,1,view());await assert.rejects(p.openEnvelope({...s,id:p.newPrimary().id},e,0));});
test('repeated and older sequence rejected',async()=>{const s=p.newPrimary(),e=await p.seal(s,2,view());await assert.rejects(p.openEnvelope(s,e,2));await assert.rejects(p.openEnvelope(s,e,3));});
test('later full snapshot can skip intermediate updates',async()=>{const s=p.newPrimary(),v=view();assert.deepEqual(await p.openEnvelope(s,await p.seal(s,20,v),1),v);});
test('fresh nonce for repeated payload',async()=>{const s=p.newPrimary(),v=view();assert.notEqual((await p.seal(s,1,v)).iv,(await p.seal(s,2,v)).iv);});
test('invalid balance state rejected',async()=>{const s=p.newPrimary();await assert.rejects(p.seal(s,1,{...view(),capacityCKB:null}));await assert.rejects(p.seal(s,1,{...view(),balanceState:'unavailable'}));});
test('mainnet address rejected by projection',()=>assert.throws(()=>p.validateView({...view(),address:'ckb1mainnet'})));
test('read capability cannot publish or revoke; write capability cannot read',async()=>{const{s,call}=await setup();assert.equal((await call('publish',s.readToken,{envelope:await p.seal(s,1,view())})).status,404);assert.equal((await call('revoke',s.readToken)).status,404);assert.equal((await call('read',s.writeToken)).status,404);});
test('relay stores latest encrypted snapshot only',async()=>{const{s,call}=await setup();const e=await p.seal(s,1,view());assert.equal((await call('publish',s.writeToken,{envelope:e})).status,200);const r=await call('read',s.readToken);assert.deepEqual(r.body.envelope,e);assert(!JSON.stringify(r).includes('test-node'));});
test('relay rejects stale and duplicate publication',async()=>{const{s,call}=await setup();const e=await p.seal(s,2,view());await call('publish',s.writeToken,{envelope:e});assert.equal((await call('publish',s.writeToken,{envelope:e})).status,409);assert.equal((await call('publish',s.writeToken,{envelope:await p.seal(s,1,view())})).status,409);});
test('atomic concurrent writes cannot lower sequence',async()=>{const{s,call}=await setup();const envelopes=await Promise.all([1,3,2].map(n=>p.seal(s,n,view())));await Promise.all(envelopes.map(envelope=>call('publish',s.writeToken,{envelope})));assert.equal((await call('read',s.readToken)).body.envelope.seq,3);});
test('revocation removes read and publish access',async()=>{const{s,call}=await setup();assert.equal((await call('revoke',s.writeToken)).status,200);assert.equal((await call('read',s.readToken)).status,404);assert.equal((await call('publish',s.writeToken,{envelope:await p.seal(s,1,view())})).status,404);});
test('expired sessions do not renew by publication',async()=>{let now=Date.now();const{s,call}=await setup(memoryStore(()=>now));now+=TTL_SECONDS*1000+1;assert.equal((await call('read',s.readToken)).status,404);assert.equal((await call('publish',s.writeToken,{envelope:await p.seal(s,1,view())})).status,404);});
test('unknown capability and session rejected',async()=>{const{s,call}=await setup();assert.equal((await call('read',p.newPrimary().readToken)).status,404);assert.equal((await handleRelay({action:'read',id:p.newPrimary().id,token:s.readToken},memoryStore())).status,404);});
test('create cannot replace an existing session',async()=>{const{s,call}=await setup();assert.equal((await call('create',s.writeToken,{readHash:await p.readHash(s)})).status,409);});
test('same read/write credentials rejected',async()=>{const s=p.newPrimary();assert.equal((await handleRelay({action:'create',id:s.id,token:s.writeToken,readHash:createHash('sha256').update(s.writeToken).digest('hex')},memoryStore())).status,400);});
test('malformed and oversized messages fail closed',async()=>{const{s,call}=await setup();assert.equal((await call('publish',s.writeToken,{envelope:{v:1,seq:1,iv:'bad',data:'bad'}})).status,400);assert.equal((await call('publish',s.writeToken,{junk:'x'.repeat(33000)})).status,413);assert.equal((await call('start-node',s.writeToken)).status,400);});
test('production adapter fails closed without credentials',()=>assert.throws(()=>redisStore({url:'',token:''})));
test('Redis adapter uses server-side EVAL and never sends encryption key',async()=>{const s=p.newPrimary(),commands=[];const store=redisStore({url:'https://example.invalid',token:'server-only',fetcher:async(_u,opts)=>{commands.push(JSON.parse(opts.body));return new Response(JSON.stringify({result:'ok'}));}});await store.create(s.id,{writeHash:'a'.repeat(64),readHash:'b'.repeat(64),envelope:null,expiresAt:1});await store.publish(s.id,'a'.repeat(64),await p.seal(s,1,view()));assert.equal(commands.length,2);assert(commands.every(c=>c[0]==='EVAL'));assert(!JSON.stringify(commands).includes(s.key));});

test('actual HTTP relay synchronizes two independent companion links and selectively revokes',async()=>{
  const {startSyncTestServer}=await import('../scripts/sync-test-server.mjs');const server=await startSyncTestServer({compiled:process.env.FC_SYNC_COMPILED});
  const post=async(action,s,token,extra={})=>{const r=await fetch(server.url+'/api/sync',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,id:s.id,token,...extra})});return {status:r.status,body:await r.json()};};
  try{
    const a=p.newPrimary(),b=p.newPrimary();for(const s of[a,b])assert.equal((await post('create',s,s.writeToken,{readHash:await p.readHash(s)})).status,201);
    for(const seq of[1,2,3])for(const s of[a,b])assert.equal((await post('publish',s,s.writeToken,{envelope:await p.seal(s,seq,{...view(),capacityCKB:`${seq}.00000000`})})).status,200);
    for(const s of[a,b]){const reader=p.parseInvitation(p.invitation(s,server.url));const r=await post('read',reader,reader.readToken);assert.equal(r.status,200);assert.equal((await p.openEnvelope(reader,r.body.envelope,1)).capacityCKB,'3.00000000');}
    server.setOnline(false);assert.equal((await post('read',a,a.readToken)).status,503);server.setOnline(true);assert.equal((await post('read',a,a.readToken)).status,200);
    assert.equal((await post('revoke',a,a.writeToken)).status,200);assert.equal((await post('read',a,a.readToken)).status,404);assert.equal((await post('read',b,b.readToken)).status,200);
    assert(server.requests().filter(r=>r.action==='publish').every(r=>!JSON.stringify(r.body).includes('test-node')&&!JSON.stringify(r.body).includes('capacityCKB')));
  }finally{await server.close();}
});
test('production wallet observation handler rejects invalid/mainnet address before RPC',async()=>{
  const {default:handler}=await import('../api/wallet-observe.mjs');let status=0,body;
  const response={setHeader(){},status(s){status=s;return this;},json(b){body=b;return this;}};
  await handler({method:'POST',headers:{'content-type':'application/json',host:'example.test',origin:'https://example.test'},body:{address:'ckb1invalid'}},response);assert.equal(status,400);assert.match(body.error,/Testnet/);
});
test('production sync API rejects cross-origin and non-JSON requests',async()=>{
  const {default:handler}=await import('../api/sync.mjs');let status=0;
  const response={setHeader(){},status(s){status=s;return this;},json(){return this;}};
  await handler({method:'POST',headers:{origin:'https://bad.example',host:'good.example','content-type':'application/json'}},response);assert.equal(status,403);
  await handler({method:'POST',headers:{host:'good.example','content-type':'text/plain'}},response);assert.equal(status,415);
});
