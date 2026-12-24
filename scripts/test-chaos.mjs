#!/usr/bin/env node
/**
 * Many sync sessions at once over a deliberately terrible network (repeatable with --seed).
 * Rules that must always hold: a companion never goes back to an older balance, never shows a
 * balance long after it was replaced, always catches up when the network heals, and always ends on revoke.
 */
import { createSyncCompanion, createSyncSource } from '../packages/browser-sdk/dist/sdk/sync.js';
import { handleRelay, memoryStore } from '../packages/browser-sdk/dist/relay/syncRelay.js';
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : Number(process.argv[i + 1]); };
const sessions = arg('--sessions', 60), seconds = arg('--seconds', 75), seed = arg('--seed', 20261224), sleep = ms => new Promise(r => setTimeout(r, ms));
let state = seed >>> 0; const rnd = () => { state = state + 0x6D2B79F5 | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const store = memoryStore(), faults = {}, bad = []; let chaos = true, requests = 0;
const count = n => { faults[n] = (faults[n] || 0) + 1; };
async function network(_url, { body, signal }) {
  requests++; const input = JSON.parse(body), json = (s, b) => new Response(JSON.stringify(b), { status: s });
  const wait = ms => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(new DOMException('aborted', 'AbortError')); }, { once: true }); });
  const deliver = async () => { const r = await handleRelay(input, store); return json(r.status, r.body); };
  if (!chaos || input.action === 'create' || input.action === 'revoke') { await wait(rnd() * 60); return deliver(); }
  const x = rnd();
  if (x < .10) { count('dropped'); await wait(rnd() * 500); throw TypeError('Failed to fetch'); }
  if (x < .18) { count('reply lost'); await deliver(); throw TypeError('Failed to fetch'); }
  if (x < .24) { count('sent twice'); await deliver(); return deliver(); }
  if (x < .29) { count('server error'); return json(503, { error: 'x' }); }
  if (x < .31) { count('unreadable reply'); return new Response('<html>', { status: 200 }); }
  if (x < .33) { count('hangs until timeout'); await wait(60_000); }
  if (x < .50) { count('slow'); await wait(rnd() * 4000); return deliver(); }
  if (x < .56) { count('slow reply, old data'); const r = await deliver(); await wait(rnd() * 3000); return r; }
  await wait(rnd() * 120); return deliver();
}
const all = await Promise.all(Array.from({ length: sessions }, async (_, i) => {
  const s = { i, value: 1, replaced: new Map(), shown: 0, updates: 0, live: 0, samples: 0 };
  s.source = createSyncSource({ fetcher: network, getView: () => ({ observedAt: new Date().toISOString(), address: 'ckt1example', capacityCKB: s.value + '.00000000', balanceObservedAt: new Date().toISOString(), balanceState: 'fresh', node: null }) });
  s.link = await s.source.createLink();
  s.companion = createSyncCompanion({ fetcher: network, invitation: s.link.url('https://a.example/'), onChange({ view }) { if (!view) return; const v = parseInt(view.capacityCKB, 10); s.updates++; if (v < s.shown) bad.push(`session ${i}: went back ${s.shown} -> ${v}`); if (v > s.value) bad.push(`session ${i}: unknown value ${v}`); s.shown = v; } });
  return s;
}));
const end = Date.now() + seconds * 1000; let worstAge = 0;
while (Date.now() < end) {
  await sleep(250);
  for (const s of all) {
    if (rnd() < .06) { s.replaced.set(s.value, Date.now()); s.value++; void s.source.publish(); }
    const { view, status } = s.companion.state(); s.samples++; if (status === 'synced') s.live++; if (status === 'ended') { bad.push(`session ${s.i}: ended by a network fault`); continue; }
    if (view) { const since = s.replaced.get(parseInt(view.capacityCKB, 10)), age = since ? Date.now() - since : 0; worstAge = Math.max(worstAge, age); if (age > 17_500) bad.push(`session ${s.i}: old balance shown for ${age} ms`); }
  }
}
chaos = false; const healed = Date.now(); let slowest = 0;
await Promise.all(all.map(async s => { while (s.companion.state().view?.capacityCKB !== s.value + '.00000000') { if (Date.now() - healed > 45_000) { bad.push(`session ${s.i}: did not catch up (${s.companion.state().status})`); return; } await sleep(50); } slowest = Math.max(slowest, Date.now() - healed); }));
await Promise.all(all.map(s => s.source.close())); const t = Date.now();
await Promise.all(all.map(async s => { while (s.companion.state().status !== 'ended') { if (Date.now() - t > 40_000) { bad.push(`session ${s.i}: still open after revoke`); s.companion.close(); return; } await sleep(50); } }));
const live = all.reduce((n, s) => n + s.live, 0) / all.reduce((n, s) => n + s.samples, 0);
console.log(`seed ${seed}: ${sessions} sessions, ${seconds} s, ${requests} requests, ${all.reduce((n, s) => n + s.value - 1, 0)} balance changes\nfaults: ${Object.entries(faults).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`live ${(live * 100).toFixed(0)}% of the time under faults; oldest replaced balance shown: ${(worstAge / 1000).toFixed(1)} s; all caught up ${(slowest / 1000).toFixed(1)} s after the network healed`);
console.log(bad.length ? `FAIL ${bad.length} violations:\n` + [...new Set(bad)].slice(0, 12).join('\n') : 'PASS no rule was broken'); if (bad.length) process.exitCode = 1;
