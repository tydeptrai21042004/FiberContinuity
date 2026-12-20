/** Wallet observation is read-only; malformed or stale RPC data is not a balance. */
export const OBSERVATION_STALE_MS = 60_000;
export function isFreshObservation(at: unknown, now = Date.now()): boolean {
  if (typeof at !== 'string') return false;
  const time = Date.parse(at);
  return Number.isFinite(time) && Math.abs(now - time) < OBSERVATION_STALE_MS;
}
export function decodeObservation(value: unknown, address: string, now = Date.now()): {
  capacityCKB: string | null;
  balanceObservedAt: string | null;
  balanceState: 'fresh' | 'unavailable';
} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid wallet observation');
  const b = value as Record<string, unknown>;
  if (b.address !== address || b.network !== 'ckb_testnet') throw Error('Unexpected network or address');
  const timestamp = typeof b.at === 'string' && isFreshObservation(b.at, now) ? b.at : null;
  const capacity = b.complete === true && b.synced === true && typeof b.capacityCKB === 'string' &&
    /^\d{1,30}\.\d{8}$/.test(b.capacityCKB) && timestamp !== null ? b.capacityCKB : null;
  return { capacityCKB: capacity, balanceObservedAt: timestamp, balanceState: capacity !== null ? 'fresh' : 'unavailable' };
}
