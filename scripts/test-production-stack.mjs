#!/usr/bin/env node
/**
 * The deployed system, rebuilt locally: production bundle, the exact headers and rewrites from
 * vercel.json, the real /api functions, and real Redis behind an Upstash-style REST address.
 * With --runtime-cache: a stand-in for Vercel's Runtime Cache instead, as on a site without Redis.
 * Only the CKB RPC and the internet are replaced. Needs `npm run build` and Redis (FC_REDIS_PORT).
 */
import { chromium } from 'playwright';
import { createClient } from 'redis';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import assert from 'node:assert/strict';
import settings from '../public-testnet-config.json' with { type: 'json' };
import { installRpcFixture } from './fiber-rpc-fixture.mjs';
import { checkRelay } from './check-live-relay.mjs';
const pass = m => console.log('PASS ' + m), vercel = JSON.parse(readFileSync('vercel.json', 'utf8')), root = resolve('dist');
const useCache = process.argv.includes('--runtime-cache'), memory = new Map();
for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']) delete process.env[k];
if (!useCache) { process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.invalid'; process.env.UPSTASH_REDIS_REST_TOKEN = 'local-only'; }
// Like the real client, a failing cache is silent: reads miss and writes are lost.
const wait = () => new Promise(r => setTimeout(r, 15)), up = () => storage === 'ok';
if (useCache) globalThis[Symbol.for('@vercel/request-context')] = { get: () => ({ cache: {
  async get(k) { await wait(); return up() ? structuredClone(memory.get(k) ?? null) : null; }, async set(k, v) { await wait(); if (up()) memory.set(k, structuredClone(v)); }, async delete(k) { await wait(); if (up()) memory.delete(k); } } }) };
const redis = useCache ? null : createClient({ url: 'redis://127.0.0.1:' + Number(process.env.FC_REDIS_PORT || 6379), socket: { connectTimeout: 3000, reconnectStrategy: false } });
redis?.on('error', () => {}); await redis?.connect();
let storage = 'ok', capacity = 12500000000n, rpcCalls = 0; const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(url);
  if (u.hostname === 'upstash.invalid') {
    if (storage === 'down') throw TypeError('fetch failed'); if (storage === 'quota') return Response.json({ error: 'ERR max requests limit exceeded' }, { status: 400 });
    return Response.json({ result: await redis.sendCommand(JSON.parse(init.body).map(String)) });
  }
  if (u.origin === new URL(settings.rpcUrl).origin) { const { method, id } = JSON.parse(init.body); rpcCalls++; return Response.json({ jsonrpc: '2.0', id, result: method === 'get_blockchain_info' ? { chain: 'ckb_testnet', is_initial_block_download: false } : { objects: [{ output: { capacity: '0x' + capacity.toString(16) } }], last_cursor: '0x' } }); }
  if (u.hostname === '127.0.0.1') return real(url, init); throw Error('Unexpected request to ' + u.hostname);
};
const api = {}; for (const n of ['sync', 'health', 'wallet-observe']) api['/api/' + n] = (await import(`../api/${n}.mjs`)).default;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  for (const { key, value } of vercel.headers[0].headers) res.setHeader(key, value);
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (api[path]) {
    let raw = ''; for await (const c of req) raw += c;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
    req.headers['x-real-ip'] = '198.51.100.20'; res.status = c => { res.statusCode = c; return res; }; res.json = b => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); return res; };
    return void await api[path](req, res);
  }
  let file = resolve(root, '.' + path); if (file !== root && !file.startsWith(root + sep)) return void res.writeHead(403).end();
  if (!existsSync(file) || !statSync(file).isFile()) { if (new RegExp('^' + vercel.rewrites[0].source + '$').test(path)) file = join(root, 'index.html'); else return void res.writeHead(404).end(); }
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? { executablePath: process.env.FC_CHROMIUM_EXECUTABLE } : {}) });
try {
  const live = await checkRelay(url); assert.equal(live.verdict, 'passed', JSON.stringify(live)); assert.equal(live.storage, useCache ? 'vercel-runtime-cache' : 'redis'); pass('live relay check against the real functions and ' + live.storage);
  const problems = [], open = async (options = {}) => { const c = await browser.newContext(options); await installRpcFixture(c, settings.rpcUrl); const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (/Content Security Policy|Refused to|blocked by/i.test(m.text())) problems.push(m.text()); }); return p; };
  const T = (p, n) => p.locator(`[data-el="${n}"]`), A = (p, n) => p.locator(`[data-act="${n}"]`);
  const has = (p, n, v, timeout = 15_000) => p.waitForFunction(([n, v]) => document.querySelector(`[data-el="${n}"]`)?.textContent.includes(v), [n, v], { timeout });
  const a = await open(), b = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const workers = []; a.on('worker', w => workers.push(w.url()));
  await a.goto(url); assert(await a.evaluate(() => crossOriginIsolated)); await A(a, 'sample').click(); await has(a, 'balance', '125.00000000');
  await A(a, 'pair').click(); await has(a, 'notice', 'Private link ready'); const link = await a.locator('.fw-link input').inputValue();
  await b.goto(link); await A(b, 'join').click(); await has(b, 'connection', 'Synced'); await has(b, 'balance', '125.00000000');
  assert(workers.some(w => w.startsWith('blob:')), 'Background timer worker did not start under the production CSP'); pass('desktop and phone pair under production headers; background worker runs');
  capacity = 30000000000n; await a.waitForTimeout(6000); await A(a, 'refresh').click(); const t = Date.now(); await has(b, 'balance', '300.00000000'); pass(`balance change reaches the phone in ${Date.now() - t} ms`);
  const stored = useCache ? JSON.stringify([...memory]) : (await Promise.all((await redis.keys('fc:sync:v1:*')).map(async k => k + (await redis.get(k))))).join(''); for (const x of ['198.51.100.20', '300.0', 'ckt1', ...new URL(link).hash.split('.').slice(1)]) assert(!stored.includes(x), 'Readable data in storage'); pass('storage holds no address, balance, key or IP in readable form');
  storage = 'down'; await has(b, 'connection', 'Offline'); assert.equal(await T(b, 'balance').textContent(), '—'); await A(a, 'pair').click(); await has(a, 'notice', useCache ? 'RELAY_STORAGE_ERROR' : 'RELAY_STORAGE_UNREACHABLE'); assert.match(await T(a, 'balance').textContent(), /300/);
  if (!useCache) { storage = 'quota'; await a.waitForTimeout(300); await A(a, 'pair').click(); await has(a, 'notice', 'RELAY_STORAGE_QUOTA'); } pass('storage failure: reason shown, source wallet still works, companion hides the balance');
  storage = 'ok'; await has(b, 'connection', 'Synced', 40_000); pass('recovers by itself when storage returns');
  await A(a, 'revoke-all').click(); await has(b, 'role', 'Primary'); pass('revoke reaches the phone');
  const before = rpcCalls, burst = await Promise.all(Array.from({ length: 60 }, () => real(url + '/api/wallet-observe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: settings.watchedAddress }) }).then(r => r.status)));
  assert(rpcCalls - before <= 2, `60 requests caused ${rpcCalls - before} RPC calls`); assert(burst.includes(429) && burst.includes(200)); pass(`60 balance requests at once cause ${rpcCalls - before} RPC calls; excess gets 429`);
  const n = await open(); await n.goto(url); await n.getByRole('button', { name: /Real Fiber testnet/i }).click(); await n.getByTestId('run-hosted-full-cycle').click(); await n.getByTestId('hosted-smoke-result').waitFor({ timeout: 120_000 });
  const r = JSON.parse(await n.getByTestId('hosted-smoke-result').textContent()); assert(r.checks.zeroChannelRestartVerified && !r.failurePhase, JSON.stringify(r)); pass('real Fiber node: full backup and restore cycle under production headers');
  assert.deepEqual(problems, []); pass('no script error or security-policy violation');
} finally { await browser.close(); server.closeAllConnections(); server.close(); if (redis) { for (const k of await redis.keys('fc:sync:v1:*')) await redis.del(k); await redis.quit(); } }
