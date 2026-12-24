export const LINK_TTL_MS = 30 * 60_000;
export const STALE_MS = 16_000;
export const POLL_MS = 2_500;
export const PUBLISH_MS = 4_000;
/** A source tab in the background may only be able to publish about once a minute. */
export const BACKGROUND_STALE_MS = 75_000;
export const HIDDEN_POLL_MS = 10_000;
export const MAX_LINKS = 4;
export const MAX_RETRY_MS = 15_000;
export const BOOKMARK_KEY = 'fc.sync.encrypted-companion.v1';
export function retryDelay(failures: number, status?: number, base = POLL_MS): number {
  if(status === 429) return 60_000;
  return Math.min(MAX_RETRY_MS, base * 2 ** Math.min(4, Math.max(0, failures-1)));
}
export function expiryValid(value: unknown, now = Date.now()): value is number {
  return typeof value==='number' && Number.isSafeInteger(value) && value>now && value<=now+LINK_TTL_MS+30_000;
}
export function staleLimit(source?: 'active'|'background'): number { return source === 'background' ? BACKGROUND_STALE_MS : STALE_MS; }
export function freshSnapshot(observedAt: string, now=Date.now(), limit=STALE_MS): boolean {
  const at=Date.parse(observedAt);
  return Number.isFinite(at)&&Math.abs(now-at)<limit;
}
export function ownInvitation(value: string, origin: string): string {
  const trimmed=value.trim();
  if(trimmed.length>4096)throw Error('Invalid pairing link');
  if(trimmed.startsWith('#fc-sync=')||trimmed.startsWith('fc-sync='))return trimmed;
  const url=new URL(trimmed);
  if(url.origin!==origin||url.username||url.password||url.search)throw Error('Use a private link from this wallet site.');
  return url.hash;
}
