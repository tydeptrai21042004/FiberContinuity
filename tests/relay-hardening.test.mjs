import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { clientAddress, CLIENT_CREATE_LIMIT, GLOBAL_CREATE_LIMIT, handleRelay, memoryStore, redisCredentials, redisStore } from '../server/syncRelay.mjs';
import { healthHandler } from '../api/health.mjs';
import { checkRelay } from '../scripts/check-live-relay.mjs';
const hex = n => randomBytes(n).toString('hex');
const create = (store, client) => handleRelay({ action:'create', id:hex(16), token:hex(32), readHash:createHash('sha256').update(hex(32)).digest('hex') }, store, { client });
const res = () => ({ code:0, body:null, headers:{}, setHeader(k,v){this.headers[k]=v;}, status(c){this.code=c;return this;}, json(b){this.body=b;return this;} });
test('one address is limited, others are not, and the window resets', async () => {
  let now = 1_800_000_000_000; const store = memoryStore(() => now);
  for (let i=0;i<CLIENT_CREATE_LIMIT;i++) assert.equal((await create(store,'a')).status, 201);
  assert.equal((await create(store,'a')).status, 429); assert.equal((await create(store,'b')).status, 201);
  now += 60_000; assert.equal((await create(store,'a')).status, 201);
});
test('refused callers do not consume the global budget', async () => {
  const store = memoryStore(() => 1_800_000_000_000);
  for (let i=0;i<GLOBAL_CREATE_LIMIT+50;i++) await create(store,'flood');
  assert.equal((await create(store,'other')).status, 201);
});
test('global limit still applies to many addresses', async () => {
  const store = memoryStore(() => 1_800_000_000_000); let last;
  for (let i=0;i<=GLOBAL_CREATE_LIMIT;i++) last = await create(store,'ip'+i);
  assert.equal(last.status, 429);
});
test('client address prefers platform headers and groups IPv6 by /64', () => {
  assert.equal(clientAddress({'x-real-ip':'198.51.100.7','x-forwarded-for':'1.1.1.1'}), '198.51.100.7');
  assert.equal(clientAddress({'x-forwarded-for':'198.51.100.7, 10.0.0.1'}), '198.51.100.7');
  assert.equal(clientAddress({'x-real-ip':'2001:db8:1:2::1'}), clientAddress({'x-real-ip':'2001:0db8:0001:0002:ffff:1:2:3'}));
  assert.notEqual(clientAddress({'x-real-ip':'2001:db8:1:2::1'}), clientAddress({'x-real-ip':'2001:db8:1:3::1'}));
  assert.equal(clientAddress({'x-real-ip':'::ffff:198.51.100.7'}), '198.51.100.7'); assert.equal(clientAddress({}), undefined);
});
test('every relay reply carries relay time', async () => {
  const before = Date.now();
  for (const input of [null, {action:'read',id:hex(16),token:hex(32)}]) { const r = await handleRelay(input, memoryStore()); assert(r.body.now >= before && r.body.now <= Date.now()); }
});
test('raw addresses never reach storage', async () => {
  const sent = []; const store = redisStore({url:'https://fixture.invalid',token:'t',fetcher:async(_u,o)=>{sent.push(o.body);return new Response(JSON.stringify({result:'ok'}));}});
  await create(store,'198.51.100.7'); assert.equal(sent.length,1); assert(!sent[0].includes('198.51.100.7'));
});
test('either credential naming works, partial pairs do not mix', () => {
  assert.deepEqual(redisCredentials({KV_REST_API_URL:'u',KV_REST_API_TOKEN:'t'}), {url:'u',token:'t'});
  assert.deepEqual(redisCredentials({UPSTASH_REDIS_REST_URL:'a',KV_REST_API_TOKEN:'t'}), {url:'',token:''});
});
test('storage failures are classified without leaking provider text', async () => {
  const cases = [[async()=>{throw Error('dns secret-host');},'RELAY_STORAGE_UNREACHABLE'],[async()=>new Response('{"error":"WRONGPASS secret"}',{status:401}),'RELAY_STORAGE_AUTH'],
    [async()=>new Response('{"error":"ERR max requests limit exceeded. secret"}',{status:400}),'RELAY_STORAGE_QUOTA'],[async()=>new Response('oops',{status:500}),'RELAY_STORAGE_ERROR']];
  for (const [fetcher, code] of cases) {
    const r = res(); await healthHandler(()=>redisStore({url:'https://x.invalid',token:'t',fetcher}))({method:'GET'}, r);
    assert.equal(r.code,503); assert.equal(r.body.relay,code); assert(!JSON.stringify(r.body).includes('secret'));
  }
  const r = res(); await healthHandler(()=>redisStore({url:'',token:''}))({method:'GET'}, r); assert.equal(r.body.relay,'RELAY_NOT_CONFIGURED');
});
test('live check passes on a working site, reports the reason on a broken one, and leaves no link behind', async () => {
  let broken = false; const store = memoryStore(); const ids = [];
  const server = createServer(async (req, out) => {
    const send = (s,b) => { out.writeHead(s,{'content-type':'application/json'}); out.end(JSON.stringify(b)); };
    if (broken) return send(503,{code:'RELAY_NOT_CONFIGURED',relay:'RELAY_NOT_CONFIGURED'});
    if (req.url==='/api/health') return send(200,{ok:true,now:Date.now()});
    let raw=''; for await (const c of req) raw+=c; const input=JSON.parse(raw); ids.push([input.id,input.token]); const r=await handleRelay(input,store); if(r.body.envelope)r.body.envelope=Object.fromEntries(Object.entries(r.body.envelope).reverse()); send(r.status,r.body);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r)); const url=`http://127.0.0.1:${server.address().port}`;
  try {
    const good = await checkRelay(url); assert.equal(good.verdict,'passed',JSON.stringify(good)); assert.equal(good.steps.length,8);
    for (const [id,token] of ids) assert.equal((await handleRelay({action:'read',id,token},store)).status,404);
    broken = true; const bad = await checkRelay(url); assert.equal(bad.verdict,'failed'); assert.equal(bad.relayCode,'RELAY_NOT_CONFIGURED');
  } finally { server.close(); }
  await assert.rejects(checkRelay('http://example.com'));
});

test('balance lookups are shared, failures are not remembered, and each address has a budget', async () => {
  const { observeGuard } = await import('../server/observeGuard.mjs'); let now = 1_800_000_000_000, calls = 0;
  const g = observeGuard({ now: () => now, perMinute: 3 }), load = async () => { calls++; return { complete: true, calls }; };
  await Promise.all([g.share('a', load), g.share('a', load)]); assert.equal(calls, 1); await g.share('b', load); assert.equal(calls, 2);
  now += 5_001; await g.share('a', load); assert.equal(calls, 3);
  await assert.rejects(g.share('c', async () => { throw Error('x'); })); assert.deepEqual(await g.share('c', async () => ({ complete: false })), { complete: false }); await Promise.resolve(); assert.equal((await g.share('c', load)).complete, true);
  assert.deepEqual([1,2,3,4].map(() => g.allow('ip')), [true,true,true,false]); assert.equal(g.allow('other'), true); now += 60_000; assert.equal(g.allow('ip'), true);
});
