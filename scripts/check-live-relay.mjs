#!/usr/bin/env node
/**
 * Proves that device pairing works on the DEPLOYED site: health, create, publish, read,
 * wrong-capability refusal, revoke, and refusal after revocation.
 * Uses one random link with synthetic ciphertext; no wallet data, keys or credentials.
 *   node scripts/check-live-relay.mjs [https://your-site.example]
 */
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const hex = n => randomBytes(n).toString('hex');
export async function checkRelay(site, { fetcher = fetch, timeoutMs = 15_000 } = {}) {
  const base = new URL(site);
  const local = ['127.0.0.1', 'localhost'].includes(base.hostname);
  if (base.protocol !== 'https:' && !local) throw Error('Use the HTTPS address of the deployment');
  const id = hex(16), write = hex(32), read = hex(32), steps = [];
  const envelope = { v: 1, seq: 1, iv: randomBytes(12).toString('base64'), data: randomBytes(48).toString('base64') };
  let created = false, revoked = false, relayCode = null, storage = null, clockSkewMs = null;
  async function request(path, init) {
    const started = Date.now();
    try {
      const res = await fetcher(new URL(path, base), { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
      const body = await res.json().catch(() => ({}));
      const code = body?.code ?? body?.relay;
      if (typeof code === 'string' && /^RELAY_[A-Z_]{3,40}$/.test(code)) relayCode = code;
      if (['redis', 'vercel-runtime-cache'].includes(body?.storage)) storage = body.storage;
      if (Number.isFinite(body?.now)) clockSkewMs = Math.round(body.now - (started + Date.now()) / 2);
      return { status: res.status, body, ms: Date.now() - started };
    } catch (error) { return { status: 0, body: {}, ms: Date.now() - started, error: error?.name || 'Error' }; }
  }
  const call = (action, token, extra = {}) => request('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, id, token, ...extra }) });
  const step = (name, r, ok) => { steps.push({ name, ok, status: r.status, ms: r.ms, ...(r.error ? { error: r.error } : {}) }); return ok; };
  try {
    let r = await request('/api/health', { method: 'GET' }); step('health', r, r.status === 200 && r.body.ok === true);
    r = await call('create', write, { readHash: createHash('sha256').update(read).digest('hex') });
    created = step('create', r, r.status === 201 && r.body.expiresAt > r.body.now);
    if (created) {
      r = await call('publish', write, { envelope }); step('publish', r, r.status === 200);
      r = await call('read', read); step('read-back-exact', r, r.status === 200 && Object.keys(envelope).every(k => r.body.envelope?.[k] === envelope[k]) /* Redis may reorder fields */);
      r = await call('read', write); step('write-key-cannot-read', r, r.status === 404);
      r = await call('revoke', read); step('read-key-cannot-revoke', r, r.status === 404);
      r = await call('revoke', write); revoked = step('revoke', r, r.status === 200);
      r = await call('read', read); step('unreadable-after-revoke', r, r.status === 404);
    }
  } finally { if (created && !revoked) await call('revoke', write); }
  return { schema: 'fiber-continuity-live-relay-v1', site: base.origin, at: new Date().toISOString(), commit: process.env.GITHUB_SHA || null,
    verdict: steps.length === 8 && steps.every(s => s.ok) ? 'passed' : 'failed', relayCode, storage, clockSkewMs, steps };
}
const HELP = {
  RELAY_NOT_CONFIGURED: 'No pairing storage reached the function. Deploy the latest version on Vercel; it uses the built-in Runtime Cache and needs no setup. Redis is optional.',
  RELAY_STORAGE_ERROR: 'Pairing storage did not confirm a change. Run the check again; if health also fails on the Hobby plan, check whether the monthly Runtime Cache allowance is used up (Vercel > Observability > Runtime Cache).',
  RELAY_BAD_URL: 'UPSTASH_REDIS_REST_URL must be the https:// REST address, not the redis:// address.',
  RELAY_STORAGE_AUTH: 'Upstash rejected the token. Copy the REST token again (not the read-only one) and redeploy.',
  RELAY_STORAGE_QUOTA: 'The Upstash plan limit is reached. Check usage in the Upstash console.',
  RELAY_STORAGE_UNREACHABLE: 'The Upstash database cannot be reached. It may be paused, deleted, or the URL is wrong.'
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await checkRelay(process.argv[2] || process.env.FIBER_CONTINUITY_URL || 'https://fiber-continuity.vercel.app');
  mkdirSync('evidence/runs', { recursive: true });
  writeFileSync('evidence/runs/live-relay.json', JSON.stringify(report, null, 2) + '\n');
  for (const s of report.steps) console.log(`${s.ok ? 'PASS' : 'FAIL'} ${s.name} (HTTP ${s.status}, ${s.ms} ms)`);
  console.log(`Live relay ${report.verdict.toUpperCase()} on ${report.site}${report.storage ? ` (storage: ${report.storage})` : ''}`);
  if (report.verdict !== 'passed') { console.error(HELP[report.relayCode] || 'Open Vercel > Logs, filter by /api/sync, and look for [FiberContinuity][sync-relay].'); process.exitCode = 1; }
}
