import type { FiberSnapshot, RestoreTargetAssessment } from "../core/types.js";
import type { NativeRecoveryHooks } from "./FiberJsAdapter.js";
/**
 * Host integration for a version-pinned Fiber JS testnet node.
 * Implementations MUST be supplied by the SAME ORIGIN as the real Fiber database.
 * No default hook claims that fiber-js.stop() flushes or fences its workers.
 */
export interface ColdFiberHost {
    databaseName: string;
    /** A stable identity derived from the wallet's persisted original secret key. */
    nodeId: string;
    fiberVersion: string;
    network: "testnet";
    networkIdentity: string;
    /** Fences cooperating same-origin browser tabs. The host must separately
     * prove worker shutdown; Web Locks cannot control arbitrary external writers. */
    acquireExclusiveRecoveryLease(): Promise<() => void | Promise<void>>;
    /** Stop new writes and inspect a stable node state, BEFORE stopping the node. */
    quiesceAndInspect(): Promise<FiberSnapshot>;
    /** Stop Fiber and all writers. Do not claim a definitive write-flush
     * acknowledgement on Fiber JS v0.9.1. */
    stopAndFence(): Promise<void>;
    /** Fail unless ALL writer processes and connections are conclusively stopped. */
    assertOfflineAndExclusive(): Promise<void>;
    /** Resume the previously quiesced node after creating a backup. */
    resumeAfterBackup(): Promise<void>;
    /**
     * Start restored state in a GUARANTEED ISOLATED, non-paying/non-signing mode.
     * If isolation cannot be guaranteed by the host, throw and leave it stopped.
     */
    startRestoredForIsolatedInspection(): Promise<void>;
}
/**
 * These are operational primitives, NOT a claim that stock fiber-js exposes a
 * guaranteed quiesce/flush API. Connect a reviewed host lifecycle implementation.
 */
export declare function createIndexedDbColdHooks(host: ColdFiberHost): {
    recovery: NativeRecoveryHooks;
    assessRestoreTarget: (source: FiberSnapshot, current: FiberSnapshot) => Promise<RestoreTargetAssessment>;
};
