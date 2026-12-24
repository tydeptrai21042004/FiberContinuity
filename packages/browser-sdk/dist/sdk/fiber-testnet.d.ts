/**
 * REAL backup, restore and device migration for a stopped, zero-channel Fiber Testnet node.
 * Uses @nervosnetwork/fiber-js 0.10.1 (peer dependency) inside a cross-origin-isolated page.
 * Nodes with any channel are refused. Mainnet is refused. This is not funded-channel recovery.
 */
import { PINNED_FIBER_VERSION } from '../adapters/ManagedFiberTestnetHost.js';
import type { RecoveryArchive } from '../core/types.js';
export { PINNED_FIBER_VERSION };
export declare const ZERO_CHANNEL_ACKNOWLEDGEMENT = "stopped-zero-channel-testnet-only";
export interface TestnetNodeOptions {
    /** `fc-testnet-` plus 8-90 of a-z, 0-9, "-". Use the same value on the new device. */
    profile: string;
    /** 32-byte hex secrets. They are never put in the archive: move them separately. */
    fiberKeyHex: string;
    ckbKeyHex: string;
    ckbRpcUrl: string;
    acknowledge: typeof ZERO_CHANNEL_ACKNOWLEDGEMENT;
}
export interface NodeInfo {
    nodeId: string;
    channels: 0;
    runtime: string;
}
export interface RestoreResult {
    nodeId: string; /** True if an earlier, interrupted restore was completed. */
    resumed: boolean;
    bytes: number;
}
export interface TestnetNode {
    readonly running: boolean;
    start(): Promise<NodeInfo>;
    stop(): Promise<void>;
    /** Encrypted archive of the complete stopped database. */
    backup(password: string): Promise<RecoveryArchive>;
    /** Writes only into a missing or empty profile, then reads everything back. Safe to repeat after a crash. */
    restore(archive: RecoveryArchive, password: string): Promise<RestoreResult>;
    /** First start after `restore`: checks the bytes again and requires the same node identity. */
    startRestored(): Promise<NodeInfo>;
    /** On the OLD device, after a move: this browser will refuse to start this node again. */
    retire(): Promise<void>;
}
export declare function createTestnetNode(options: TestnetNodeOptions): Promise<TestnetNode>;
