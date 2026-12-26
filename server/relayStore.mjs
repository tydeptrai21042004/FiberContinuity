import { getCache } from '@vercel/functions';
import { setTimeout as sleep } from 'node:timers/promises';
import { CLIENT_CREATE_LIMIT, GLOBAL_CREATE_LIMIT, PUBLISH_LIMIT, READ_LIMIT, RelayStorageError, TTL_SECONDS, redisCredentials, redisStore } from './syncRelay.mjs';
const SEEN_EVERY_MS = 10_000;
// A cache miss can mean "revoked" or "cache not working". One small probe tells them apart; its result is reused.
const PROBE_MISS_MS = 5_000, PROBE_HEALTH_MS = 30_000, RETRIES_PER_MINUTE = 120;
// The cache can return the previous value for a moment after a change (seen on the live site). Look again before calling it a failure.
const SETTLE_MS = 2_500;
/**
 * Vercel's built-in Runtime Cache: shared by all function instances in one region, no account or variables.
 * Outside Vercel the library silently uses private memory, which two instances cannot share. Refuse that.
 */
export function runtimeCache(env = process.env) {
  const context = globalThis[Symbol.for('@vercel/request-context')]?.get?.();
  if (!context?.cache && !(env.RUNTIME_CACHE_ENDPOINT && env.RUNTIME_CACHE_HEADERS)) throw new RelayStorageError('RELAY_NOT_CONFIGURED');
  return getCache({ namespace: 'fc-sync-v1' });
}
// Counters live in one function instance: a brake on abuse, weaker than the shared Redis counters.
function counters() {
  let window = -1, counts = new Map();
  return (key, limit, now) => {
    const minute = Math.floor(now / 60_000); if (minute !== window) { window = minute; counts = new Map(); }
    const n = (counts.get(key) || 0) + 1; counts.set(key, n); return n > limit;
  };
}
const sharedCounters = counters(), sharedProbe = { okAt: -Infinity, running: null }, sharedRevoked = new Map();
/**
 * Same contract as redisStore. A cache has no transactions, so a link is split into parts with one writer each:
 * "meta" is written once and replaced by a "revoked" mark. A late publish can therefore never bring a revoked link back.
 */
export function cacheStore({ cache = runtimeCache(), now = Date.now, limited = sharedCounters, probeState = sharedProbe, revoked = sharedRevoked, retryMs = 150 } = {}) {
  const metaKey = id => `${id}:meta`, dataKey = id => `${id}:data`, seenKey = id => `${id}:seen`;
  const run = async work => { try { return await work(); } catch { throw new RelayStorageError('RELAY_STORAGE_ERROR'); } };
  const get = key => run(() => cache.get(key));
  const set = (key, value, ttl = TTL_SECONDS) => run(() => cache.set(key, value, { ttl, name: 'fc-sync' }));
  const left = meta => Math.max(1, Math.ceil((meta.expiresAt - now()) / 1000));
  // The library reports a timeout as a miss. Look again before telling a device that its link is gone.
  async function settled(check) {
    const until = Date.now() + SETTLE_MS; do { if (await check()) return; await sleep(retryMs); } while (Date.now() < until);
    throw new RelayStorageError('RELAY_STORAGE_ERROR');
  }
  function noteRevoked(id, until) { for (const [k, t] of revoked) if (t <= now()) revoked.delete(k); revoked.set(id, until); }
  async function meta(id) {
    if (revoked.has(id)) return null;
    for (let attempt = 0; ; attempt++) {
      const m = await get(metaKey(id)); if (m) return !m.revoked && m.expiresAt > now() ? m : null;
      // Bounded, so requests for made-up links cannot keep functions waiting.
      if (attempt === 2 || limited('retry', RETRIES_PER_MINUTE, now())) break; await sleep(retryMs);
    }
    // During an outage answer "unavailable", so devices retry instead of dropping a link that still exists.
    await probe(PROBE_MISS_MS); return null;
  }
  async function probe(maxAge) {
    const age = now() - probeState.okAt; if (age >= 0 && age < maxAge) return;
    probeState.running ??= (async () => {
      const value = now() + Math.random(); await set('health', value, 60);
      // Another instance may write at the same moment, so any recent value proves that storage works.
      await settled(async () => { const stored = await get('health'); return typeof stored === 'number' && Math.abs(stored - value) < 10_000; });
      probeState.okAt = now();
    })().finally(() => { probeState.running = null; });
    await probeState.running;
  }
  const owned = async (id, field, hash) => { const m = await meta(id); return m && m[field] === hash ? m : null; };
  return {
    async create(id, r, client) {
      if (client && limited('client:' + client, CLIENT_CREATE_LIMIT, now())) return 'rate';
      if (limited('create', GLOBAL_CREATE_LIMIT, now())) return 'rate';
      if (await get(metaKey(id))) return 'exists';
      await set(metaKey(id), { writeHash: r.writeHash, readHash: r.readHash, expiresAt: r.expiresAt });
      // Failed writes are silent, so read back before promising a link.
      if ((await meta(id))?.writeHash !== r.writeHash) throw new RelayStorageError('RELAY_STORAGE_ERROR');
      return 'ok';
    },
    async read(id, hash) {
      const m = await owned(id, 'readHash', hash); if (!m) return null;
      if (limited('read:' + id, READ_LIMIT, now())) return 'rate';
      const envelope = await get(dataKey(id));
      if (!limited(`seen:${id}:${Math.floor(now() / SEEN_EVERY_MS)}`, 1, now())) await set(seenKey(id), now(), left(m));
      return { envelope: envelope ?? null, expiresAt: m.expiresAt };
    },
    async publish(id, hash, envelope) {
      const m = await owned(id, 'writeHash', hash); if (!m) return 'missing';
      if (limited('publish:' + id, PUBLISH_LIMIT, now())) return 'rate';
      const [old, seen] = await Promise.all([get(dataKey(id)), get(seenKey(id))]);
      if (old && envelope.seq <= old.seq) return 'stale';
      await set(dataKey(id), envelope, left(m)); return { status: 'ok', seenAt: seen ?? null };
    },
    async status(id, hash) {
      const m = await owned(id, 'writeHash', hash); if (!m) return null;
      if (limited('publish:' + id, PUBLISH_LIMIT, now())) return 'rate';
      const [data, seen] = await Promise.all([get(dataKey(id)), get(seenKey(id))]);
      return { expiresAt: m.expiresAt, seq: data?.seq ?? 0, seenAt: seen ?? null };
    },
    async revoke(id, hash) {
      const m = await owned(id, 'writeHash', hash); if (!m) return 'missing';
      // A mark, not a deletion: a missing entry could also mean that a read timed out.
      await set(metaKey(id), { revoked: true, expiresAt: m.expiresAt }, left(m));
      // Never report "revoked" while the link still works.
      await settled(async () => (await get(metaKey(id)))?.revoked === true);
      noteRevoked(id, m.expiresAt);
      await run(() => Promise.all([cache.delete(dataKey(id)), cache.delete(seenKey(id))])); return 'ok';
    },
    // Runs on every page visit: at most one storage write per 30 seconds and function instance.
    async ping() { await probe(PROBE_HEALTH_MS); return true; }
  };
}
/** Redis when a complete pair of credentials exists, otherwise the Runtime Cache. */
export function relayStore(env = process.env) {
  const redis = redisCredentials(env);
  return redis.url ? { ...redisStore(redis), storage: 'redis' } : { ...cacheStore({ cache: runtimeCache(env) }), storage: 'vercel-runtime-cache' };
}
