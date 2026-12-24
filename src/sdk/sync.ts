/**
 * Headless, read-only wallet-view sync for any app: one source, up to four companions.
 * No wallet key, database or signing right is ever sent. The relay sees only ciphertext.
 */
import { RelayClock } from '../sync/clock.js';
import { invitation, newPrimary, openEnvelope, parseInvitation, readHash, relay, RelayError, seal, validateView,
  type Envelope, type Invite, type Primary, type RelayOptions, type WalletView } from '../sync/protocol.js';
import { expiryValid, freshSnapshot, HIDDEN_POLL_MS, MAX_LINKS, POLL_MS, PUBLISH_MS, retryDelay, staleLimit } from '../sync/reliability.js';
import { startTicker } from '../sync/ticker.js';
export { RelayError, validateView, MAX_LINKS };
export type { WalletView };
export type SyncStatus = 'connecting' | 'synced' | 'source-background' | 'source-stale' | 'offline' | 'ended';
export interface SyncOptions {
  /** Your relay endpoint. Same-origin `/api/sync` by default. */
  relayUrl?: string;
  fetcher?: typeof fetch;
}
export interface SourceOptions extends SyncOptions {
  /** Called before each publish. Return only what a companion may see; unknown fields are dropped. */
  getView(): WalletView;
  onError?(error: unknown): void;
}
export interface SyncLink { readonly id: string; readonly label: string; readonly expiresAt: number; /** When a companion last read this link (relay time), or null. */ readonly lastSeenAt: number | null; url(base: string): string }
export interface SyncSource {
  createLink(label?: string): Promise<SyncLink>;
  links(): SyncLink[];
  /** Call when your data changes; otherwise a heartbeat is sent about every 4 seconds. */
  publish(): Promise<void>;
  revoke(id: string): Promise<void>;
  /** Revokes every link, then stops. */
  close(): Promise<void>;
}
const hidden = () => typeof document !== 'undefined' && document.hidden;

export function createSyncSource(options: SourceOptions): SyncSource {
  const clock = new RelayClock(), abort = new AbortController();
  const net: RelayOptions = { endpoint: options.relayUrl, fetcher: options.fetcher, clock };
  type Item = { session: Primary; label: string; failures: number; next: number; seen: number | null };
  const items = new Map<string, Item>();
  let running: Promise<void> | null = null, again = false, closed = false, pending = 0;
  const view = (item: Item): SyncLink => ({ id: item.session.id, label: item.label, expiresAt: item.session.expiresAt, lastSeenAt: item.seen, url: base => invitation(item.session, base) });
  async function send(item: Item, force: boolean) {
    const s = item.session;
    if (s.expiresAt <= clock.now()) { items.delete(s.id); return; }
    if (Date.now() < item.next && !(force && item.failures === 0)) return;
    try {
      const current = validateView(options.getView());
      const sealed = await seal(s, ++s.seq, { ...current, observedAt: clock.iso(), source: hidden() ? 'background' : 'active' });
      if (closed || !items.has(s.id)) return;
      const reply = await relay('publish', s.id, s.writeToken, { envelope: sealed }, abort.signal, net);
      if (typeof reply.seenAt === 'number') item.seen = reply.seenAt;
      item.failures = 0; item.next = Date.now() + PUBLISH_MS;
    } catch (error) {
      if (closed) return;
      const status = error instanceof RelayError ? error.status : undefined;
      if (status === 404) { items.delete(s.id); return; }
      if (status === 409) { const r = await relay('status', s.id, s.writeToken, {}, abort.signal, net).catch(() => null); s.seq = Math.max(s.seq, r?.seq ?? 0); }
      item.failures++; item.next = Date.now() + retryDelay(item.failures, status, PUBLISH_MS);
      options.onError?.(error);
    }
  }
  function publish(force = true): Promise<void> {
    if (closed) return Promise.resolve();
    if (running) { again ||= force; return running; }
    running = (async () => {
      do { again = false; await Promise.all([...items.values()].map(i => send(i, force))); } while (again && !closed);
    })().finally(() => { running = null; });
    return running;
  }
  const wake = () => void publish();
  // Timers and listeners exist only while there is something to publish.
  let stop: (() => void) | null = null;
  function run() {
    if (stop) return;
    const end = startTicker(1000, () => { if (items.size) void publish(false); else idle(); });
    globalThis.document?.addEventListener('visibilitychange', wake); globalThis.window?.addEventListener('online', wake);
    stop = () => { end(); globalThis.document?.removeEventListener('visibilitychange', wake); globalThis.window?.removeEventListener('online', wake); };
  }
  function idle() { stop?.(); stop = null; }
  async function revoke(id: string) {
    const item = items.get(id); if (!item) return;
    await relay('revoke', id, item.session.writeToken, {}, undefined, net).catch(e => { if (!(e instanceof RelayError && e.status === 404)) throw e; });
    items.delete(id); if (!items.size) idle();
  }
  return {
    async createLink(label = 'Device') {
      if (closed) throw Error('This source is closed.');
      if (items.size + pending >= MAX_LINKS) throw Error(`At most ${MAX_LINKS} links per source.`);
      validateView(options.getView()); // fail before anything is created
      const session = newPrimary(); pending++;
      try {
        const reply = await relay('create', session.id, session.writeToken, { readHash: await readHash(session) }, abort.signal, net);
        if (!expiryValid(reply.expiresAt, clock.now())) throw Error('The relay returned an invalid expiry.');
        session.expiresAt = reply.expiresAt;
      } finally { pending--; }
      const item: Item = { session, label: label.slice(0, 40), failures: 0, next: 0, seen: null };
      items.set(session.id, item); run(); await publish(); return view(item);
    },
    links: () => [...items.values()].map(view), publish: () => publish(), revoke,
    async close() {
      if (closed) return; const all = await Promise.allSettled([...items.keys()].map(revoke));
      closed = true; idle(); abort.abort();
      if (all.some(x => x.status === 'rejected')) throw Error('Some links could not be revoked; they expire within 30 minutes.');
    }
  };
}

export interface CompanionState { status: SyncStatus; /** null whenever the data is too old to show. */ view: WalletView | null; lastUpdate: number | null; expiresAt: number | null }
export interface CompanionOptions extends SyncOptions { /** Full link or its `#fc-sync=…` part. */ invitation: string; onChange?(state: CompanionState): void }
export interface SyncCompanion { state(): CompanionState; subscribe(listener: (state: CompanionState) => void): () => void; refresh(): Promise<void>; close(): void }

export function createSyncCompanion(options: CompanionOptions): SyncCompanion {
  const invite: Invite = parseInvitation(options.invitation);
  const clock = new RelayClock(), net: RelayOptions = { endpoint: options.relayUrl, fetcher: options.fetcher, clock };
  const listeners = new Set<(s: CompanionState) => void>(); if (options.onChange) listeners.add(options.onChange);
  let latest: WalletView | null = null, last: Envelope | null = null, at = 0, expires: number | null = null;
  let failures = 0, next = 0, polling: Promise<void> | null = null, ended = false, offline = false, abort = new AbortController();
  let current: CompanionState = { status: 'connecting', view: null, lastUpdate: null, expiresAt: null };
  function emit() {
    let status: SyncStatus = 'connecting';
    if (ended) status = 'ended'; else if (offline) status = 'offline';
    else if (latest) { const limit = staleLimit(latest.source), old = clock.now() - at > limit || !freshSnapshot(latest.observedAt, clock.now(), limit); status = old ? 'source-stale' : latest.source === 'background' ? 'source-background' : 'synced'; }
    const show = status === 'synced' || status === 'source-background';
    const changed: CompanionState = { status, view: show ? latest : null, lastUpdate: latest ? at : null, expiresAt: expires };
    if (changed.status === current.status && changed.view === current.view && changed.lastUpdate === current.lastUpdate) return;
    current = changed; for (const l of listeners) l(current);
  }
  function end() { ended = true; latest = null; stop(); abort.abort(); globalThis.document?.removeEventListener('visibilitychange', wake); globalThis.window?.removeEventListener('online', switched); emit(); }
  async function once() {
    const signal = abort.signal;
    try {
      const reply = await relay('read', invite.id, invite.readToken, {}, signal, net); if (ended) return;
      if (!expiryValid(reply.expiresAt, clock.now()) || (expires !== null && reply.expiresAt !== expires)) { end(); return; }
      expires = reply.expiresAt; const e = reply.envelope;
      if (e) {
        if (last && (e.seq < last.seq || (e.seq === last.seq && (e.iv !== last.iv || e.data !== last.data)))) throw Error('The relay returned an older or changed snapshot.');
        if (!last || e.seq > last.seq) { latest = await openEnvelope(invite, e, last?.seq ?? 0); last = { ...e }; at = clock.now(); }
      } else if (last) throw Error('The relay lost the snapshot.');
      failures = 0; offline = false; next = Date.now() + (hidden() ? HIDDEN_POLL_MS : POLL_MS);
    } catch (error) {
      if (ended) return; if (signal.aborted) { next = 0; return; }
      const status = error instanceof RelayError ? error.status : undefined;
      if (status === 404) { end(); return; }
      failures++;
      // One lost request is normal on a phone. The age limit still hides data that is too old.
      if (failures > 1 || status === 429 || !latest) offline = true;
      next = Date.now() + retryDelay(failures, status);
    } finally { if (!ended) emit(); }
  }
  const refresh = (): Promise<void> => ended ? Promise.resolve() : polling ??= once().finally(() => { polling = null; });
  const wake = () => { next = Math.min(next, failures ? next : 0); };
  const switched = () => { abort.abort(); abort = new AbortController(); next = 0; };
  const stop = startTicker(500, () => { if (expires !== null && clock.now() >= expires) { end(); return; } if (Date.now() >= next) void refresh(); emit(); });
  globalThis.document?.addEventListener('visibilitychange', wake); globalThis.window?.addEventListener('online', switched);
  void refresh();
  return { state: () => current, subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; }, refresh, close: () => { if (!ended) end(); } };
}
