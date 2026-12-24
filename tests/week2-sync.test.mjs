import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { handleRelay, memoryStore, READ_LIMIT, PUBLISH_LIMIT } from '../server/syncRelay.mjs';
const p=await import(process.env.FC_SYNC_PROTOCOL);
const r=await import(pathToFileURL(join(process.env.FC_SYNC_COMPILED,'sync/reliability.js')).href);
const b=await import(pathToFileURL(join(process.env.FC_SYNC_COMPILED,'sync/bookmark.js')).href);
const password='synthetic local password';
const origin='https://wallet.example';
const view={observedAt:new Date().toISOString(),address:'ckt1example',capacityCKB:'0.00000000',balanceObservedAt:new Date().toISOString(),balanceState:'fresh',node:null};
const setup=async(store=memoryStore())=>{const s=p.newPrimary(),call=(action,token,extra={})=>handleRelay({action,id:s.id,token,...extra},store);assert.equal((await call('create',s.writeToken,{readHash:await p.readHash(s)})).status,201);return {s,call};};
test('backoff grows and is capped at 15 seconds',()=>{assert.deepEqual([1,2,3,4,5,100].map(n=>r.retryDelay(n)),[2500,5000,10000,15000,15000,15000]);});
test('HTTP 429 stays at 60 seconds',()=>assert.equal(r.retryDelay(1,429),60000));
test('expiration accepts bounded future only',()=>{const now=Date.now();assert(r.expiryValid(now+1800000,now));for(const bad of [null,NaN,now-1,now+1900000,'1'])assert(!r.expiryValid(bad,now));});
test('stale and future snapshots cannot be marked fresh',()=>{const now=Date.now();assert(r.freshSnapshot(new Date(now).toISOString(),now));for(const n of [-16000,16000])assert(!r.freshSnapshot(new Date(now+n).toISOString(),now));});
test('same-origin link and raw fragment accepted',()=>{let s=p.newPrimary(),url=p.invitation(s,origin);assert.deepEqual(p.parseInvitation(r.ownInvitation(url,origin)),p.parseInvitation(url));assert.equal(r.ownInvitation(new URL(url).hash,origin),new URL(url).hash);});
test('foreign origin, credentials and query strings rejected',()=>{const s=p.newPrimary();for(const url of ['https://foreign.example','https://a:b@wallet.example','https://wallet.example/?x=1'])assert.throws(()=>r.ownInvitation(p.invitation(s,url),origin));});
test('bookmark roundtrip preserves only read invitation and expiration',async()=>{const s=p.newPrimary(),expiry=Date.now()+1800000,raw=await b.saveBookmark(s,expiry,password,origin);for(const secret of [s.key,s.readToken,s.writeToken,s.id,password])assert(!raw.includes(secret));const saved=await b.unlockBookmark(raw,password,origin);assert.equal(saved.expiresAt,expiry);assert.deepEqual(p.parseInvitation(saved.fragment),{id:s.id,readToken:s.readToken,key:s.key});});
test('bookmark wrong password and different origin rejected',async()=>{const raw=await b.saveBookmark(p.newPrimary(),Date.now()+1800000,password,origin);await assert.rejects(b.unlockBookmark(raw,'incorrect password',origin));await assert.rejects(b.unlockBookmark(raw,password,'https://other.example'));});
test('bookmark nonce and salt randomized',async()=>{const s=p.newPrimary(),expiry=Date.now()+1800000;const [a,bk]=await Promise.all([b.saveBookmark(s,expiry,password,origin),b.saveBookmark(s,expiry,password,origin)]);assert.notEqual(JSON.parse(a).iv,JSON.parse(bk).iv);assert.notEqual(JSON.parse(a).salt,JSON.parse(bk).salt);});
test('bookmark ciphertext and expiry authenticated',async()=>{const raw=await b.saveBookmark(p.newPrimary(),Date.now()+1700000,password,origin),a=JSON.parse(raw);await assert.rejects(b.unlockBookmark(JSON.stringify({...a,data:(a.data[0]==='A'?'B':'A')+a.data.slice(1)}),password,origin));await assert.rejects(b.unlockBookmark(JSON.stringify({...a,expiresAt:a.expiresAt+1000}),password,origin));});
test('bookmark malformed, oversized, expired and short password rejected',async()=>{const raw=await b.saveBookmark(p.newPrimary(),Date.now()+1800000,password,origin);assert.throws(()=>b.inspectBookmark(raw,Date.now()+1900000));for(const a of ['{}','x'.repeat(4097),'null','not json'])assert.throws(()=>b.inspectBookmark(a));await assert.rejects(b.saveBookmark(p.newPrimary(),Date.now()+1800000,'short',origin));});
test('read rate limit isolated by capability; unauthorized reads do not exhaust it',async()=>{const store=memoryStore(),{s,call}=await setup(store),other=await setup(store);for(let i=0;i<READ_LIMIT+1;i++)assert.equal((await call('read',s.writeToken)).status,404);for(let i=0;i<READ_LIMIT;i++)assert.equal((await call('read',s.readToken)).status,200);assert.equal((await call('read',s.readToken)).status,429);assert.equal((await other.call('read',other.s.readToken)).status,200);assert.equal((await call('revoke',s.writeToken)).status,200);});
test('publish rate limit independent of read, sequence retained',async()=>{const{s,call}=await setup();const envelope=await p.seal(s,1,view);for(let i=0;i<PUBLISH_LIMIT;i++)await call('publish',s.writeToken,{envelope});assert.equal((await call('publish',s.writeToken,{envelope})).status,429);assert.equal((await call('read',s.readToken)).body.envelope.seq,1);});
test('rate limit resets in a new window without extending expiry',async()=>{let now=Date.now();const{s,call}=await setup(memoryStore(()=>now));const expiry=(await call('read',s.readToken)).body.expiresAt;for(let i=1;i<READ_LIMIT;i++)await call('read',s.readToken);assert.equal((await call('read',s.readToken)).status,429);now+=60000;const read=await call('read',s.readToken);assert.equal(read.status,200);assert.equal(read.body.expiresAt,expiry);});
test('unexpected fields rejected rather than storing private data',async()=>{const{s,call}=await setup();assert.equal((await call('read',s.readToken,{key:s.key})).status,400);const e=await p.seal(s,1,view);assert.equal((await call('publish',s.writeToken,{envelope:{...e,privateKey:'synthetic'}})).status,400);});
test('UTF-8 byte length enforced',async()=>{const{s,call}=await setup();assert.equal((await call('read',s.readToken,{junk:'😀'.repeat(9000)})).status,413);});
test('API rejects malformed JSON and deceptive media types without storage',async()=>{const{default:handler}=await import('../api/sync.mjs');const response={code:0,setHeader(){},status(c){this.code=c;return this;},json(){return this;}};for(const [type,body,expected] of [['application/json','{',400],['application/jsonp','{}',415],['application/json',null,400]]){await handler({method:'POST',headers:{host:'example.test','content-type':type},body},response);assert.equal(response.code,expected);}});

test('shared clock keeps the most precise reading and notices a changed device clock',async()=>{
  const {RelayClock}=await import(pathToFileURL(join(process.env.FC_SYNC_COMPILED,'sync/clock.js')).href);
  const T=1800000000000;let local=T;const c=new RelayClock(()=>local);
  // Relay is 60 s ahead. A 4 s reply that was really answered at once reads 2 s wrong.
  local=T+4000;c.observe(T+60000,T);assert.equal(c.offsetMs,58000);
  c.observe(local+60000,local,local+40);assert(Math.abs(c.offsetMs-60000)<=20);
  c.observe(local+60000,local,local+6000);assert(Math.abs(c.offsetMs-60000)<=20,'a slow reply must not replace a precise reading');
  c.observe(local-30000,local,local+40);assert(Math.abs(c.offsetMs+30000)<=20,'a real clock change is adopted');
  const kept=c.offsetMs;for(const [n,s,r] of [['x',1,2],[NaN,1,2],[T,local+5,local],[T,local,local+20000]])c.observe(n,s,r);assert.equal(c.offsetMs,kept);
});

test('presence: the source learns when a link is read, and its own checks do not count',async()=>{
  let now=1800000000000;const {s,call}=await setup(memoryStore(()=>now));assert.equal((await call('status',s.writeToken)).body.seenAt,null);assert.equal((await call('status',s.readToken)).status,404);
  assert.equal((await call('publish',s.writeToken,{envelope:await p.seal(s,1,view)})).body.seenAt,null);
  await call('read',s.writeToken);assert.equal((await call('status',s.writeToken)).body.seenAt,null,'a refused read is not a view');
  await call('read',s.readToken);now+=5000;const r=await call('status',s.writeToken);assert.deepEqual([r.body.seenAt,r.body.seq],[1800000000000,1]);
});
test('amounts keep full precision when formatted and compared',async()=>{
  const w=await import(pathToFileURL(join(process.env.FC_SYNC_COMPILED,'wallet/amount.js')).href);
  assert.deepEqual(w.splitAmount('12345678901234567890.12345678'),['12,345,678,901,234,567,890','.12345678']);assert.deepEqual(w.splitAmount('0.00000000'),['0','.00000000']);
  assert.equal(w.amountChange('10000.00000000','10250.50000000'),'+250.5');assert.equal(w.amountChange('1.00000000','0.99999999'),'−0.00000001');assert.equal(w.amountChange('0.00000000','1234567.00000000'),'+1,234,567');
});
