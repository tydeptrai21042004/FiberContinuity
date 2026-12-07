import { type RecoveryProgressCallback } from '../core/continuity.js';
import { ContinuityError } from '../core/errors.js';
import { parseArchive, MAX_ARCHIVE_JSON_BYTES } from '../core/archive.js';
import type { FiberSnapshot, RecoveryArchive, RecoveryPreflight, RecoveryReport } from '../core/types.js';
export { ContinuityError, parseArchive, MAX_ARCHIVE_JSON_BYTES };
export type { FiberSnapshot, RecoveryArchive, RecoveryPreflight, RecoveryReport, RecoveryProgressCallback };
export declare const SDK_VERSION = "1.1.0";
export type RecoveryMode = 'simulation' | 'testnet-observation';
export interface RuntimeSupport {
    mode: RecoveryMode;
    recoveryEnabled: boolean;
    reason: string;
}
export interface RecoveryClient {
    readonly support: Readonly<RuntimeSupport>;
    inspect(): Promise<FiberSnapshot>;
    createBackup(password: string): Promise<RecoveryArchive>;
    authenticate(archive: RecoveryArchive, password: string): Promise<void>;
    preflight(archive: RecoveryArchive, password: string): Promise<RecoveryPreflight>;
    restore(archive: RecoveryArchive, password: string, progress?: RecoveryProgressCallback): Promise<RecoveryReport>;
}
export interface DemoRecoveryClient extends RecoveryClient {
    simulateLoss(): void;
}
export declare function isSafePreflight(value: RecoveryPreflight): boolean;
/** Minimal public evidence: intentionally excludes snapshots, node IDs, raw error text and archive contents. */
export declare function publicRecoverySummary(report: RecoveryReport, support: RuntimeSupport): {
    schema: string;
    sdkVersion: string;
    mode: RecoveryMode;
    overall: "healthy" | "degraded" | "unsafe";
    checkedAt: string;
    checks: {
        status: import("../core/types.js").CheckStatus;
    }[];
    fundedChannelRecoveryVerified: false;
};
/** Creates a self-contained deterministic simulation, never a real Fiber node. */
export declare function createRecoveryClient(): DemoRecoveryClient;
