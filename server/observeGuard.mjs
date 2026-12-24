/**
 * Keeps the public balance endpoint from being used to flood the CKB RPC.
 * Per server instance: identical lookups are shared for a few seconds, and each network
 * address has a small budget. Needs no storage, so balances still work when Redis is down.
 */
export function observeGuard({ now = Date.now, ttlMs = 5_000, perMinute = 40, maxEntries = 500 } = {}) {
  const cache = new Map(), clients = new Map(); let minute = -1;
  return {
    allow(client) {
      const m = Math.floor(now() / 60_000); if (m !== minute) { minute = m; clients.clear(); }
      if (!client) return true; const n = (clients.get(client) || 0) + 1; clients.set(client, n); return n <= perMinute;
    },
    share(key, load) {
      const hit = cache.get(key); if (hit && hit.until > now()) return hit.value;
      cache.delete(key); while (cache.size >= maxEntries) cache.delete(cache.keys().next().value);
      const entry = { until: now() + ttlMs, value: Promise.resolve().then(load) }; cache.set(key, entry);
      // Never remember a failure or an incomplete answer.
      entry.value.then(v => { if (v?.complete !== true && cache.get(key) === entry) cache.delete(key); }, () => { if (cache.get(key) === entry) cache.delete(key); });
      return entry.value;
    }
  };
}
