import type { FiberSnapshot } from "../core/types.js";
import { FiberJsAdapter } from "./FiberJsAdapter.js";
import { IndexedDbColdStore } from "./IndexedDbColdStore.js";
import { type ColdFiberHost } from "./createIndexedDbColdHooks.js";
import { type TestnetRpcCheck } from "../core/testnetReadiness.js";
export declare const PINNED_FIBER_VERSION = "0.10.1";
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
export declare class ManagedFiberTestnetHost implements ColdFiberHost {
    readonly network: "testnet";
    readonly fiberVersion = "0.10.1";
    readonly networkIdentity: string;
    readonly prefix: string;
    databaseName: string;
    nodeId: string;
    private fiber;
    private activeRelease;
    private coldLeaseRelease;
    private lastSnapshot;
    private lossSimulationPermitted;
    private readonly config;
    private readonly ckbRpcUrl;
    lastRpcCheck: TestnetRpcCheck | null;
    private readonly fiberKey;
    private readonly ckbKey;
    private readonly rpc;
    private adapter;
    private constructor();
    static create(options: ManagedProfileOptions): Promise<ManagedFiberTestnetHost>;
    get running(): boolean;
    get storageKnown(): boolean;
    get canSimulateLoss(): boolean;
    get snapshot(): FiberSnapshot | null;
    private ensureNoChannels;
    /** Discover only an unambiguously new, solely host-owned IndexedDB profile. */
    start(recoveryRestart?: boolean): Promise<FiberSnapshot>;
    observe(): Promise<{
        snapshot: FiberSnapshot;
        peers: number | null;
    }>;
    connectPeer(address: string, pubkey: string): Promise<void>;
    stop(): Promise<void>;
    /** Call on the OLD device after a move. Applies to the key, so a new profile name does not get past it. */
    retire(): void;
    /** Quiescent cold mode is never entered implicitly by preflight. */
    acquireExclusiveRecoveryLease(): Promise<() => Promise<void>>;
    assertOfflineAndExclusive(): Promise<void>;
    quiesceAndInspect(): Promise<FiberSnapshot>;
    stopAndFence(): Promise<void>;
    resumeAfterBackup(): Promise<void>;
    startRestoredForIsolatedInspection(): Promise<void>;
    /**
     * Read-only verification of a previously restored, completely stopped profile.
     * This permits a journal interrupted AFTER a committed write to resume without
     * a second write or a destructive clear. No channel-safety claim is implied.
     */
    verifyRestoredBytes(source: Uint8Array): Promise<{
        checksum: string;
        bytes: number;
    }>;
    /** Used by the browser lab, not by the live engine: stopped complete DB transport. */
    withColdStore<T>(task: (store: IndexedDbColdStore) => Promise<T>): Promise<T>;
    /** The saved archive is checked again within the *same* exclusive lease as deletion.
     * This eliminates a time-of-check/time-of-use gap between verification and loss.
     */
    simulateLossForZeroChannelProfile(authenticatedBackup: Uint8Array): Promise<void>;
    /** Cold recovery bootstrap after a page refresh, WITHOUT starting an empty new node. */
    adoptColdRecoveryProfile(bytes: Uint8Array, snapshot: FiberSnapshot): Promise<void>;
    makeRecoveryAdapter(): FiberJsAdapter;
    evidence(storageReadback: "not-run" | "matched", peerCount: number | null): RealNodeEvidence;
}
