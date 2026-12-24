/**
 * Experimental, opt-in REAL @nervosnetwork/fiber-js 0.10.1 browser node host.
 * Deliberately testnet-only, isolated (no automatic bootnodes), without payment
 * or channel-writing UI. This is NOT a channel-safe restoration implementation:
 * Fiber 0.10.1 waits for worker shutdown acknowledgments; the complete
 * integration and storage lifecycle must still be validated in a real browser.
 * Do not remove the zero-channel guard without an upstream checkpoint protocol.
 */
import type { Fiber } from "@nervosnetwork/fiber-js";
import { ContinuityError } from "../core/errors";
import { browserFiberTestnetConfig } from "./browserFiberConfig";
import type { FiberSnapshot } from "../core/types";
import type { FiberLike } from "./FiberJsAdapter";
import { FiberJsAdapter } from "./FiberJsAdapter";
import { IndexedDbColdStore } from "./IndexedDbColdStore";
import { assertFiber0101StorageContract } from "./Fiber0101StorageContract";
import { createIndexedDbColdHooks, type ColdFiberHost } from "./createIndexedDbColdHooks";
import { nodeIdFromSecret, secretMatchesNode } from "../core/nodeIdentity";
import { assertNotMoved, assertStartAllowed, markNodeMoved } from "../core/coldRecoveryJournal";
import { assertSafeRpcUrl, verifyCkbTestnetRpc, type TestnetRpcCheck } from "../core/testnetReadiness";

export const PINNED_FIBER_VERSION = "0.10.1";
const PREFIX_RE = /^fc-testnet-[a-z0-9-]{8,90}$/;
const secret = (hex: string, label: string) => {
  if (!/^(?:0x)?[0-9a-fA-F]{64}$/.test(hex)) throw new Error(`${label} must be 32 bytes of hexadecimal.`);
  const chars = hex.replace(/^0x/, "");
  const n = BigInt(`0x${chars}`);
  if (n <= 0n || n >= BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141")) {
    throw new Error(`${label} is not a valid secp256k1 scalar.`);
  }
  return Uint8Array.from({ length: 32 }, (_, i) => parseInt(chars.slice(i * 2, i * 2 + 2), 16));
};
const sha = async (value: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))].map(x => x.toString(16).padStart(2, "0")).join("");
const owned = (prefix: string, name: string) => name.includes(prefix);
function requireBrowser(): void {
  if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer !== "function") throw new Error("Fiber WASM requires a cross-origin-isolated browser with SharedArrayBuffer.");
  if (!navigator.locks?.request || !indexedDB.databases) throw new Error("Browser must support Web Locks and IndexedDB.databases() for exclusive testnet recovery.");
}
async function databases(): Promise<string[]> {
  return (await indexedDB.databases()).flatMap(db => db.name ? [db.name] : []);
}
/** Browser Web Lock held across an ACTIVE node lifetime, or across a COLD operation. */
async function exclusiveProfile(name: string): Promise<() => Promise<void>> {
  requireBrowser();
  let unlock!: () => void;
  const untilRelease = new Promise<void>(resolve => { unlock = resolve; });
  let acquired!: (release: () => Promise<void>) => void;
  let denied!: (error: Error) => void;
  const ready = new Promise<() => Promise<void>>((resolve, reject) => { acquired = resolve; denied = reject; });
  // A Web Lock remains held until the request callback finishes, even after unlock().
  // Await that completion before immediately acquiring a cold-store lease.
  const lockRequest = navigator.locks.request(`fiber-continuity-profile:${name}`, { mode: "exclusive", ifAvailable: true }, async lock => {
    if (!lock) { denied(new Error("This profile is in use by another cooperating browser tab.")); return; }
    acquired(async () => { unlock(); await lockRequest; });
    await untilRelease;
  }).catch(error => denied(error instanceof Error ? error : new Error(String(error))));
  return ready;
}
export interface ManagedProfileOptions {
  prefix: string;
  fiberKeyHex: string;
  ckbRpcUrl: string;
  /** Required stable CKB signing key; never silently generate on restart. */
  ckbKeyHex: string;
}
export interface RealNodeEvidence {
  kind: "fiber-js-0.10.1-testnet-observation";
  at: string;
  prefix: string;
  databaseName: string | null;
  networkIdentity: string;
  nodeId: string | null;
  channelCount: number | null;
  peerCount: number | null;
  storageReadback: "not-run" | "matched";
  workerFlushGuarantee: "upstream-stop-contract-not-independently-certified";
  rpcChainVerified: "ckb_testnet" | "not-checked";
  channelSafety: "not-established";
}

export class ManagedFiberTestnetHost implements ColdFiberHost {
  readonly network = "testnet" as const;
  readonly fiberVersion = PINNED_FIBER_VERSION;
  readonly networkIdentity: string;
  readonly prefix: string;
  databaseName = "";
  nodeId = "";
  private fiber: Fiber | null = null;
  private activeRelease: (() => Promise<void>) | null = null;
  private coldLeaseRelease: (() => Promise<void>) | null = null;
  private lastSnapshot: FiberSnapshot | null = null;
  private lossSimulationPermitted = false;
  private readonly config: string;
  private readonly ckbRpcUrl: string;
  lastRpcCheck: TestnetRpcCheck | null = null;
  private readonly fiberKey: Uint8Array;
  private readonly ckbKey: Uint8Array;
  private readonly rpc: FiberLike = { invokeCommand: async (method, params) => {
    if (!this.fiber) throw new Error("Fiber is stopped; no RPC inspection is possible.");
    return this.fiber.invokeCommand(method, params);
  }};
  private adapter: FiberJsAdapter;
  private constructor(options: ManagedProfileOptions, config: string, identity: string) {
    this.prefix = options.prefix;
    this.ckbRpcUrl = assertSafeRpcUrl(options.ckbRpcUrl).toString();
    this.config = config;
    this.networkIdentity = identity;
    this.fiberKey = secret(options.fiberKeyHex, "Fiber node identity key");
    this.ckbKey = secret(options.ckbKeyHex, "CKB secret");
    // No configured bootnodes: start and recovery restart cannot automatically contact peers.
    this.adapter = new FiberJsAdapter({ fiber: this.rpc, version: PINNED_FIBER_VERSION,
      network: "testnet", networkIdentity: identity,
      recoveryResourceId: `fiber-cold:${options.prefix}` });
  }
  static async create(options: ManagedProfileOptions): Promise<ManagedFiberTestnetHost> {
    requireBrowser();
    if (!PREFIX_RE.test(options.prefix)) throw new Error("Use a unique profile identifier beginning fc-testnet- (8-90 safe suffix characters).");
    assertSafeRpcUrl(options.ckbRpcUrl);
    secret(options.ckbKeyHex, "CKB secret");
    secret(options.fiberKeyHex, "Fiber node identity key");
    // A Fiber object must only be created on a cross-origin-isolated page.
    const { Fiber } = await import("@nervosnetwork/fiber-js");
    const fiber = new Fiber(8 << 20, 8 << 20);
    try {
      const config = browserFiberTestnetConfig(fiber.getDefaultConfig("testnet", options.ckbRpcUrl));
      return new ManagedFiberTestnetHost(options, config, `testnet:fiber-js-0.10.1:config-sha256:${await sha(config)}`);
    } finally { await fiber.stop(); }
  }
  get running(): boolean { return this.fiber !== null; }
  get storageKnown(): boolean { return this.databaseName.length > 0; }
  get canSimulateLoss(): boolean { return !this.running && this.lossSimulationPermitted && this.lastSnapshot !== null; }
  get snapshot(): FiberSnapshot | null { return this.lastSnapshot; }
  private ensureNoChannels(snapshot: FiberSnapshot): void {
    if (snapshot.capabilities.channels === "unavailable" || snapshot.channels.length > 0) {
      throw new Error("LIVE CHANNEL STATE: cold recovery is disabled without an upstream verified atomic checkpoint and channel-safe reestablishment protocol.");
    }
  }
  /** Discover only an unambiguously new, solely host-owned IndexedDB profile. */
  async start(recoveryRestart = false): Promise<FiberSnapshot> {
    requireBrowser();
    assertNotMoved(nodeIdFromSecret(this.fiberKey));
    assertStartAllowed(this.prefix, recoveryRestart);
    if (this.fiber) throw new Error("Node already running.");
    if (this.coldLeaseRelease) throw new Error("Cold recovery lease is active.");
    // All potentially failing network/module setup happens BEFORE acquiring the
    // profile Web Lock. Otherwise a CORS/DNS error can orphan an exclusive lease.
    this.lastRpcCheck = await verifyCkbTestnetRpc(this.ckbRpcUrl);
    const { Fiber } = await import("@nervosnetwork/fiber-js");
    const release = await exclusiveProfile(this.prefix);
    this.activeRelease = release;
    let before: string[];
    try { before = await databases(); }
    catch (error) { await this.activeRelease?.(); this.activeRelease = null; throw error; }
    const freshProfile = !this.databaseName && !this.nodeId;
    if (!this.databaseName && before.some(name => owned(this.prefix, name))) {
      await this.activeRelease?.(); this.activeRelease = null;
      throw new Error("Existing IndexedDB namespace found for this profile. Fresh experimental profiles must not attach to unreviewed pre-existing state.");
    }
    // The new Fiber constructor itself can fail: release the lock in that case.
    let instance: Fiber;
    try { instance = new Fiber(); }
    catch (error) { await this.activeRelease?.(); this.activeRelease = null; throw error; }
    try {
      await instance.start(this.config, this.fiberKey, this.ckbKey, undefined, "error", this.prefix);
      this.fiber = instance;
      const snapshot = await this.adapter.inspect();
      if (this.nodeId && snapshot.nodeId !== this.nodeId) throw new Error("Persistent key returned a different Fiber node identity.");
      this.nodeId = snapshot.nodeId;
      const after = await databases();
      const candidates = after.filter(name => owned(this.prefix, name));
      const scoped = this.databaseName && after.includes(this.databaseName)
        ? [this.databaseName] : candidates;
      if (scoped.length !== 1 || (this.databaseName && !scoped.includes(this.databaseName))) {
        throw new Error(`Cannot identify exactly one Fiber IndexedDB database for this isolated profile (candidates=${scoped.length}). Refusing to guess.`);
      }
      this.databaseName = scoped[0];
      this.ensureNoChannels(snapshot);
      this.lastSnapshot = snapshot;
      this.lossSimulationPermitted = freshProfile;
      return snapshot;
    } catch (error) {
      try { await instance.stop(); }
      catch (stopError) {
        // A potentially live worker must not lose its exclusive profile lease.
        // Keep the handle so a subsequent explicit stop attempt is possible.
        this.fiber = instance;
        this.lossSimulationPermitted = false;
        throw new Error(`Fiber startup failed and worker shutdown is unconfirmed. Recovery is blocked: ${String(error)}; stop error: ${String(stopError)}`);
      }
      this.fiber = null;
      this.lossSimulationPermitted = false;
      await this.activeRelease?.(); this.activeRelease = null;
      throw error;
    }
  }
  async observe(): Promise<{ snapshot: FiberSnapshot; peers: number | null }> {
    if (!this.fiber) throw new Error("Start the node first.");
    const snapshot = await this.adapter.inspect();
    const peers = await this.fiber.listPeers().catch(() => null);
    this.lastSnapshot = snapshot;
    const items = Array.isArray(peers) ? peers : peers && typeof peers === "object" && "peers" in peers ? (peers as { peers: unknown }).peers : null;
    return { snapshot, peers: Array.isArray(items) ? items.length : null };
  }
  async connectPeer(address: string, pubkey: string): Promise<void> {
    if (!this.fiber) throw new Error("Node is stopped.");
    if (!/\/wss(?:\/|$)/.test(address) || !/^[0-9a-fA-F]{66}$/.test(pubkey.replace(/^0x/, ""))) {
      throw new Error("Provide an explicit WSS multiaddr and a valid 33-byte compressed peer pubkey.");
    }
    // Only peer connect is exposed to the real testnet lab. No payments/channel writes.
    await this.fiber.connectPeer({ address: address.replace(/\/p2p\/[^/]+$/, ""), pubkey: pubkey.replace(/^0x/, ""), addr_type: "wss" });
  }
  async stop(): Promise<void> {
    if (!this.fiber) return;
    // Observation may fail even when the node still needs to be shut down.
    // Never let an inspection error prevent explicit worker shutdown.
    let observed: FiberSnapshot | null = null;
    let inspectFailure: unknown = null;
    try { observed = await this.adapter.inspect(); }
    catch (error) { inspectFailure = error; }
    const fiber = this.fiber;
    try {
      await fiber.stop();
    } catch (error) {
      // A failed stop is NOT quiescence. Keep the node handle and active lease;
      // refuse all cold storage operations until the operator resolves the failure.
      throw new Error(`Fiber.stop() failed; worker shutdown is unconfirmed. Keep profile offline from other tabs. ${String(error)}`);
    }
    this.fiber = null;
    this.lastSnapshot = observed;
    // Only fully enumerated, empty channels can remain eligible for this lab.
    // Successful upstream stop acknowledges database work; this is
    // still not a funded-channel safety proof.
    if (!observed || observed.capabilities.channels === "unavailable" || observed.channels.length !== 0) {
      this.lossSimulationPermitted = false;
    }
    await this.activeRelease?.(); this.activeRelease = null;
    // No pre-stop inspection means no backup or restore authorization.
    if (inspectFailure) throw new Error(`Fiber stopped, but final channel inspection failed; cold backup is BLOCKED: ${String(inspectFailure)}`);
    // A resolved stop is required. Funded restores remain disabled.
  }
  /** Call on the OLD device after a move. Applies to the key, so a new profile name does not get past it. */
  retire(): void {
    if (this.fiber) throw new Error("Stop the node before marking it as moved.");
    markNodeMoved(nodeIdFromSecret(this.fiberKey));
    this.lossSimulationPermitted = false;
  }
  /** Quiescent cold mode is never entered implicitly by preflight. */
  async acquireExclusiveRecoveryLease(): Promise<() => Promise<void>> {
    if (this.fiber || this.activeRelease || this.coldLeaseRelease) throw new Error("Stop the node and finish active operations before cold recovery.");
    const release = await exclusiveProfile(this.prefix);
    this.coldLeaseRelease = release;
    return async () => {
      if (this.coldLeaseRelease === release) {
        try { await release(); }
        finally { this.coldLeaseRelease = null; }
      }
    };
  }
  async assertOfflineAndExclusive(): Promise<void> {
    if (this.fiber || this.activeRelease || !this.coldLeaseRelease) throw new Error("Cold IndexedDB access requires an explicitly stopped node and exclusive recovery lease.");
    if (!this.databaseName) throw new Error("Real Fiber database name has not been discovered.");
  }
  async quiesceAndInspect(): Promise<FiberSnapshot> {
    await this.assertOfflineAndExclusive();
    if (!this.lastSnapshot) throw new Error("No captured pre-stop node snapshot available.");
    this.ensureNoChannels(this.lastSnapshot);
    return this.lastSnapshot;
  }
  async stopAndFence(): Promise<void> { await this.assertOfflineAndExclusive(); }
  async resumeAfterBackup(): Promise<void> { /* intentionally stopped: explicit operator action required */ }
  async startRestoredForIsolatedInspection(): Promise<void> {
    await this.assertOfflineAndExclusive();
    // Require the known source snapshot to contain ZERO channels before any worker starts.
    if (!this.lastSnapshot) throw new Error("Missing last-known source snapshot.");
    this.ensureNoChannels(this.lastSnapshot);
    // Cannot start under an exclusive cold lease in the same runtime; the experiment
    // starts only after an explicit operator release and uses no bootnode connections.
    throw new Error("Restored database remains offline for manual review. Release the cold lease, then explicitly start and inspect. A safe automatic restart is not documented by upstream.");
  }
  /**
   * Read-only verification of a previously restored, completely stopped profile.
   * This permits a journal interrupted AFTER a committed write to resume without
   * a second write or a destructive clear. No channel-safety claim is implied.
   */
  async verifyRestoredBytes(source: Uint8Array): Promise<{ checksum: string; bytes: number }> {
    return this.withColdStore(async (store) => {
      const expected = await store.validateBytes(source);
      assertFiber0101StorageContract(expected);
      const actualBytes = await store.exportBytes();
      const actual = await store.validateBytes(actualBytes);
      assertFiber0101StorageContract(actual);
      if (actual.checksum !== expected.checksum) {
        throw new Error("Restored IndexedDB differs from authenticated archive. Keep profile offline and quarantined.");
      }
      return { checksum: actual.checksum, bytes: actualBytes.length };
    });
  }
  /** Used by the browser lab, not by the live engine: stopped complete DB transport. */
  async withColdStore<T>(task: (store: IndexedDbColdStore) => Promise<T>): Promise<T> {
    let release: () => Promise<void>;
    try { release = await this.acquireExclusiveRecoveryLease(); }
    catch { throw new ContinuityError("COLD_STORE_HOST_FENCE",
      "Exclusive cold-store lease could not be acquired after shutdown.", true); }
    let result!: T;
    let failure: unknown;
    let hasFailure = false;
    try {
      let store: IndexedDbColdStore;
      try { store = new IndexedDbColdStore(this.databaseName, () => this.assertOfflineAndExclusive()); }
      catch { throw new ContinuityError("COLD_STORE_HOST_NAME",
        "The discovered Fiber database name cannot be used for cold export.", true); }
      result = await task(store);
    } catch (error) { failure = error; hasFailure = true; }
    try { await release(); }
    catch { if (!hasFailure) { failure = new ContinuityError("COLD_STORE_HOST_RELEASE",
      "Exclusive cold-store lease could not be released normally.", true); hasFailure = true; } }
    if (hasFailure) throw failure;
    return result;
  }
  /** The saved archive is checked again within the *same* exclusive lease as deletion.
   * This eliminates a time-of-check/time-of-use gap between verification and loss.
   */
  async simulateLossForZeroChannelProfile(authenticatedBackup: Uint8Array): Promise<void> {
    if (!this.canSimulateLoss) throw new Error("Deliberate loss is only allowed for a newly created, observed and stopped lab-owned profile, never an adopted/recovered profile.");
    assertStartAllowed(this.prefix);
    await this.withColdStore(async store => {
      const state = await store.presence();
      if (state !== "occupied") throw new Error("Simulated loss requires an existing, verified, populated test profile.");
      const last = this.lastSnapshot;
      if (!last) throw new Error("Missing pre-loss state.");
      this.ensureNoChannels(last);
      const source = await store.validateBytes(authenticatedBackup);
      assertFiber0101StorageContract(source);
      // Both stopped-database reads and the delete happen while all cooperating
      // tabs are fenced by the SAME Web Lock. A stale saved copy is rejected.
      const current = await store.exportStableBytes();
      assertFiber0101StorageContract(current.dump);
      if (source.checksum !== current.dump.checksum) {
        throw new Error("Saved archive differs from the current complete IndexedDB state. Destructive simulation BLOCKED.");
      }
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.deleteDatabase(this.databaseName);
        // A blocked delete request cannot be cancelled. Do not reject early:
        // otherwise the lease may be released while deletion remains queued
        // and later deletes the profile outside the safety fence.
        req.onblocked = () => { /* wait for the request to finish under the lease */ };
        req.onerror = () => reject(req.error ?? new Error("IndexedDB deletion failed."));
        req.onsuccess = () => resolve();
      });
    });
    this.lossSimulationPermitted = false;
  }
  /** Cold recovery bootstrap after a page refresh, WITHOUT starting an empty new node. */
  async adoptColdRecoveryProfile(bytes: Uint8Array, snapshot: FiberSnapshot): Promise<void> {
    if (this.fiber || this.databaseName || this.nodeId) throw new Error("Recovery profile already initialized.");
    if (snapshot.network !== "testnet" || snapshot.adapter !== "fiber-js" ||
        snapshot.networkIdentity !== this.networkIdentity || snapshot.fiberVersion !== PINNED_FIBER_VERSION ||
        typeof snapshot.nodeId !== "string" || !snapshot.nodeId) throw new Error("Cold recovery source is incompatible with this pinned testnet configuration.");
    // A mistyped key must fail here, before anything is written on the new device.
    if (!secretMatchesNode(this.fiberKey, snapshot.nodeId)) {
      throw new Error("The Fiber identity secret does not belong to the node in this archive. Nothing was written.");
    }
    this.ensureNoChannels(snapshot);
    // Validation does not touch storage; no Fiber worker is started here.
    const json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as { database?: string };
    if (typeof json.database !== "string" || !owned(this.prefix, json.database)) {
      throw new Error("Archive database name does not belong to the explicitly named dedicated testnet profile.");
    }
    const store = new IndexedDbColdStore(json.database, async () => {});
    const dump = await store.validateBytes(bytes);
    assertFiber0101StorageContract(dump);
    this.databaseName = dump.database;
    this.nodeId = snapshot.nodeId;
    this.lastSnapshot = snapshot;
    this.lossSimulationPermitted = false;
  }
  makeRecoveryAdapter(): FiberJsAdapter {
    if (!this.nodeId || !this.databaseName) throw new Error("Start/inspect a real node before using recovery adapters.");
    const hooks = createIndexedDbColdHooks(this);
    return new FiberJsAdapter({ fiber: this.rpc, version: PINNED_FIBER_VERSION, network: "testnet",
      networkIdentity: this.networkIdentity, recoveryResourceId: `fiber-cold:${this.prefix}`,
      recovery: hooks.recovery, assessRestoreTarget: hooks.assessRestoreTarget,
      waitForRecoveryStable: async () => this.adapter.inspect() });
  }
  evidence(storageReadback: "not-run" | "matched", peerCount: number | null): RealNodeEvidence {
    return { kind: "fiber-js-0.10.1-testnet-observation", at: new Date().toISOString(), prefix: this.prefix,
      databaseName: this.databaseName || null, networkIdentity: this.networkIdentity,
      nodeId: this.nodeId || null, channelCount: this.lastSnapshot?.channels.length ?? null,
      peerCount, storageReadback, workerFlushGuarantee: "upstream-stop-contract-not-independently-certified", channelSafety: "not-established",
      rpcChainVerified: this.lastRpcCheck?.chain ?? "not-checked" };
  }
}
