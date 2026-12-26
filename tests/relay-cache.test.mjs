import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cacheStore, relayStore } from '../server/relayStore.mjs';
import { handleRelay, CLIENT_CREATE_LIMIT } from '../server/syncRelay.mjs';
import { checkRelay } from '../scripts/check-live-relay.mjs';
const hex = n => randomBytes(n).toString('hex'), sha = s => createHash('sha256').update(s).digest('hex');
const envelope = seq => ({ v: 1, seq, iv: randomBytes(12).toString('base64'), data: randomBytes(48).toString('base64') });
function fake() {
  const data = new Map(); const c = { data, writes: 0, misses: 0, drop: false,
    async get(k) { if (c.misses > 0) { c.misses--; return null; } return structuredClone(data.get(k) ?? null); },
    async set(k, v) { c.writes++; if (!c.drop) data.set(k, structuredClone(v)); }, async delete(k) { data.delete(k); } };
  return c;
}
/** Like the live service: for a moment after a change, reads can still return the previous value. */
function lagging(ms) {
  const c = fake(), old = new Map(), { set, delete: remove, get } = c;
  const note = k => { if (c.data.has(k)) old.set(k, { value: structuredClone(c.data.get(k)), until: Date.now() + ms }); };
  c.set = async (k, v) => { note(k); return set(k, v); }; c.delete = async k => { note(k); return remove(k); };
  c.get = async k => { const o = old.get(k); return o && Date.now() < o.until ? structuredClone(o.value) : get(k); }; return c;
}
async function link(store, client) {
  const id = hex(16), write = hex(32), read = hex(32), call = (action, token, more = {}) => handleRelay({ action, id, token, ...more }, store);
  const made = await handleRelay({ action: 'create', id, token: write, readHash: sha(read) }, store, { client }); return { id, write, read, call, made };
}
const make = (cache, more = {}) => cacheStore({ cache, retryMs: 1, probeState: { okAt: -Infinity, running: null }, ...more });
test('pair, publish, read, refuse old data and wrong keys, revoke', async () => {
  const l = await link(make(fake())), e = envelope(5); assert.equal(l.made.status, 201);
  assert.equal((await l.call('publish', l.write, { envelope: e })).status, 200); assert.deepEqual((await l.call('read', l.read)).body.envelope, e);
  assert.equal((await l.call('publish', l.write, { envelope: envelope(5) })).status, 409);
  assert.equal((await l.call('read', l.write)).status, 404); assert.equal((await l.call('revoke', l.read)).status, 404);
  const s = await l.call('status', l.write); assert.equal(s.body.seq, 5); assert(s.body.seenAt > 0);
  assert.equal((await l.call('revoke', l.write)).status, 200); assert.equal((await l.call('read', l.read)).status, 404); assert.equal((await l.call('publish', l.write, { envelope: envelope(6) })).status, 404);
});
test('a publish that overlaps revoke cannot bring the link back', async () => {
  const c = fake(), l = await link(make(c)); let release; const set = c.set, gate = new Promise(r => { release = r; });
  c.set = async (k, v) => { if (k.endsWith(':data')) await gate; return set(k, v); };
  const late = l.call('publish', l.write, { envelope: envelope(1) }); await new Promise(r => setTimeout(r, 10));
  assert.equal((await l.call('revoke', l.write)).status, 200); release(); await late; assert.equal((await l.call('read', l.read)).status, 404);
});
test('links expire, a short cache miss does not end them, and address limits apply', async () => {
  const c = fake(); let now = Date.now(); const store = make(c, { now: () => now }), l = await link(store, 'x');
  c.misses = 2; assert.equal((await l.call('read', l.read)).status, 200);
  now += 1_801_000; assert.equal((await l.call('read', l.read)).status, 404);
  now = Date.now() + 60_000; // a new minute
  for (let i = 0; i < CLIENT_CREATE_LIMIT; i++) await link(store, 'y'); assert.equal((await link(store, 'y')).made.status, 429); assert.equal((await link(store, 'z')).made.status, 201);
});
test('lost writes and failed deletes are errors, never a false success', async () => {
  const c = fake(), store = make(c); c.drop = true; await assert.rejects(link(store), { code: 'RELAY_STORAGE_ERROR' }); await assert.rejects(store.ping(), { code: 'RELAY_STORAGE_ERROR' });
  c.drop = false; const l = await link(store); c.drop = true; await assert.rejects(l.call('revoke', l.write), { code: 'RELAY_STORAGE_ERROR' });
});
test('revoke waits for a cache that is slow to forget, then every instance refuses the link', async () => {
  const c = lagging(400), store = make(c, { retryMs: 150 }), l = await link(store); assert.equal((await l.call('publish', l.write, { envelope: envelope(1) })).status, 200);
  const revoking = l.call('revoke', l.write); await new Promise(r => setTimeout(r, 50)); assert.equal((await revoking).status, 200); assert.equal((await l.call('read', l.read)).status, 404);

  const other = make(c, { revoked: new Map() }); assert.equal((await handleRelay({ action: 'read', id: l.id, token: l.read }, other)).status, 404);
});
test('a health check that first sees an older value is not an outage', async () => {
  const c = lagging(300); c.data.set('health', Date.now() - 45_000); await make(c, { retryMs: 100 }).ping();
});
test('an outage is reported as unavailable, not as a revoked link, and the link survives it', async () => {
  const c = fake(); let now = Date.now(); const l = await link(make(c, { now: () => now })); const get = c.get;
  now += 60_000; c.drop = true; c.get = async () => null;
  await assert.rejects(l.call('read', l.read), { code: 'RELAY_STORAGE_ERROR' }); await assert.rejects(l.call('publish', l.write, { envelope: envelope(1) }), { code: 'RELAY_STORAGE_ERROR' });
  c.drop = false; c.get = get; assert.equal((await l.call('publish', l.write, { envelope: envelope(1) })).status, 200); assert.equal((await l.call('read', l.read)).status, 200);
});
test('health checks and made-up links cause almost no writes and stop waiting', async () => {
  const c = fake(), at = Math.floor(Date.now() / 60_000) * 60_000, store = make(c, { now: () => at, retryMs: 1 });
  await Promise.all(Array.from({ length: 50 }, () => store.ping())); assert.equal(c.writes, 1);
  let reads = 0; const get = c.get; c.get = k => { reads++; return get(k); };
  for (let i = 0; i < 500; i++) assert.equal(await store.read(hex(16), 'x'), null); assert.equal(c.writes, 1); assert(reads <= 500 + 120, `${reads} reads`);
});
test('polling does not write on every read, and nothing readable is stored', async () => {
  const c = fake(), at = Math.floor(Date.now() / 60_000) * 60_000, l = await link(make(c, { now: () => at }), '198.51.100.7'); c.writes = 0;
  for (let i = 0; i < 10; i++) await l.call('read', l.read); assert.equal(c.writes, 1);
  const stored = JSON.stringify([...c.data]); for (const x of [l.write, l.read, '198.51.100.7']) assert(!stored.includes(x));
});
test('no private-memory fallback outside Vercel; Redis is preferred when configured', () => {
  assert.throws(() => relayStore({}), { code: 'RELAY_NOT_CONFIGURED' });
  assert.equal(relayStore({ KV_REST_API_URL: 'https://x.invalid', KV_REST_API_TOKEN: 't' }).storage, 'redis');
});
test('the real API functions in two separate processes share links through the real Vercel client', async () => {
  const data = new Map();
  const service = createServer(async (req, res) => { // stand-in for Vercel's cache service
    let raw = ''; for await (const c of req) raw += c; assert.equal(req.headers['x-test'], '1');
    if (req.method === 'POST') { data.set(req.url, raw); return res.writeHead(200).end(); }
    if (req.method === 'DELETE') { data.delete(req.url); return res.writeHead(200).end(); }
    if (!data.has(req.url)) return res.writeHead(404).end(); res.writeHead(200, { 'x-vercel-cache-state': 'fresh' }).end(data.get(req.url));
  });
  await new Promise(r => service.listen(0, '127.0.0.1', r));
  const code = `import {createServer} from 'node:http'; const api={'/api/sync':(await import('./api/sync.mjs')).default,'/api/health':(await import('./api/health.mjs')).default};
    const s=createServer(async(q,r)=>{let b='';for await(const c of q)b+=c;q.body=b;r.status=c=>{r.statusCode=c;return r};r.json=o=>{r.setHeader('content-type','application/json');r.end(JSON.stringify(o));return r};await api[q.url](q,r)}).listen(0,'127.0.0.1',()=>console.log(s.address().port));`;
  const env = { ...process.env, RUNTIME_CACHE_ENDPOINT: `http://127.0.0.1:${service.address().port}/`, RUNTIME_CACHE_HEADERS: '{"x-test":"1"}' };
  for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']) delete env[k];
  const workers = [1, 2].map(() => spawn(process.execPath, ['--input-type=module', '-e', code], { env, stdio: ['ignore', 'pipe', 'inherit'] }));
  try {
    const ports = await Promise.all(workers.map(w => new Promise((ok, no) => { w.stdout.once('data', d => ok(Number(d))); w.once('exit', () => no(Error('Function process stopped'))); }))); let n = 0;
    const report = await checkRelay('http://127.0.0.1:' + ports[0], { fetcher: (u, o) => { const x = new URL(u); x.port = ports[n++ % 2]; return fetch(x, o); } });
    assert.equal(report.verdict, 'passed', JSON.stringify(report)); assert.equal((await (await fetch(`http://127.0.0.1:${ports[1]}/api/health`)).json()).storage, 'vercel-runtime-cache');
  } finally { for (const w of workers) w.kill(); service.closeAllConnections(); service.close(); }
});
