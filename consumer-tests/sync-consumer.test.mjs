// Runs outside the repository against the installed tarball only: SDK client <-> SDK relay over real HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createSyncSource, createSyncCompanion } from '@fibercontinuity/browser-sdk/sync';
import { createNodeRelay, createRelayHandler, memoryStore } from '@fibercontinuity/browser-sdk/relay';
const wait = async (ok, ms = 12_000) => { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) throw Error('timed out'); await new Promise(r => setTimeout(r, 25)); } };
const make = balance => ({ observedAt: new Date().toISOString(), address: 'ckt1example', capacityCKB: balance, balanceObservedAt: new Date().toISOString(), balanceState: 'fresh', node: null });
async function relay(t) {
  const state = { online: true, bodies: [] }, handler = createNodeRelay({ store: memoryStore() });
  const server = createServer((q, r) => { if (!state.online) { r.writeHead(503).end('{}'); return; } q.on('data', c => state.bodies.push(String(c))); handler(q, r); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.closeAllConnections(); server.close(); });
  return { state, url: `http://127.0.0.1:${server.address().port}/api/sync` };
}
test('pair, push a change, survive an outage, revoke', { timeout: 60_000 }, async t => {
  const { state, url } = await relay(t); let balance = '10.00000000';
  const source = createSyncSource({ relayUrl: url, getView: () => ({ ...make(balance), privateKey: 'must-not-leave' }) });
  const link = await source.createLink('Phone'), states = [];
  assert.equal(link.lastSeenAt, null);
  const c = createSyncCompanion({ relayUrl: url, invitation: link.url('https://app.example/'), onChange: s => states.push(s.status) });
  t.after(() => { c.close(); return source.close(); });
  await wait(() => c.state().status === 'synced'); assert.equal(c.state().view.capacityCKB, balance); assert(!('privateKey' in c.state().view));
  await source.publish(); const seen = source.links()[0].lastSeenAt; assert(Math.abs(seen - Date.now()) < 15_000, 'source sees that the link is in use');
  balance = '11.50000000'; await source.publish(); await wait(() => c.state().view?.capacityCKB === balance, 5000);
  state.online = false; await wait(() => c.state().status === 'offline'); assert.equal(c.state().view, null);
  state.online = true; await wait(() => c.state().status === 'synced', 40_000);
  await source.revoke(link.id); await wait(() => c.state().status === 'ended'); assert.equal(c.state().view, null); assert.equal(source.links().length, 0);
  const wire = state.bodies.join(''); for (const secret of ['must-not-leave', '11.50000000', 'ckt1example']) assert(!wire.includes(secret));
});
test('four links at most, even when requested together; close revokes all', async t => {
  const { url } = await relay(t); const source = createSyncSource({ relayUrl: url, getView: () => make('1.00000000') });
  const made = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => source.createLink('d' + i)));
  assert.equal(made.filter(x => x.status === 'fulfilled').length, 4);
  const c = createSyncCompanion({ relayUrl: url, invitation: source.links()[0].url('https://a.example/') });
  await wait(() => c.state().status === 'synced'); await source.close(); await wait(() => c.state().status === 'ended');
  await assert.rejects(source.createLink('late'));
});
test('an invalid view or invitation fails before anything is created', async t => {
  const { url, state } = await relay(t);
  await assert.rejects(createSyncSource({ relayUrl: url, getView: () => ({ ...make('1.00000000'), address: 'ckb1mainnet' }) }).createLink()); assert.equal(state.bodies.length, 0);
  assert.throws(() => createSyncCompanion({ relayUrl: url, invitation: 'https://a.example/#nope' }));
});
test('fetch-style handler: origins, types and size are enforced', async () => {
  const h = createRelayHandler({ store: memoryStore(), allowedOrigins: ['https://app.example'] }), url = 'https://relay.example/api/sync';
  const post = (headers, body = '{}') => h(new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body })).then(r => r.status);
  assert.equal(await post({ origin: 'https://evil.example' }), 403); assert.equal(await post({ origin: 'https://app.example' }), 400);
  assert.equal(await post({ 'content-type': 'text/plain' }), 415); assert.equal(await post({}, 'x'.repeat(40_000)), 413); assert.equal((await h(new Request(url))).status, 405);
  const pre = o => h(new Request(url, { method: 'OPTIONS', headers: { origin: o } })), good = await pre('https://app.example');
  assert.equal(good.status, 204); assert.equal(good.headers.get('access-control-allow-origin'), 'https://app.example'); const evil = await pre('https://evil.example'); assert.equal(evil.status, 403); assert.equal(evil.headers.get('access-control-allow-origin'), null);
});
