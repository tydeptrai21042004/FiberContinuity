import type { FiberAdapter, RecoveryStabilityOptions } from "../adapters/FiberAdapter.js";
import type { FiberSnapshot, RecoveryArchive, RecoveryPreflight, RecoveryReport } from "./types.js";
import { type RecoveryJournal, type TransactionMarker } from "./operation.js";
export interface FiberContinuityOptions extends Partial<RecoveryStabilityOptions> {
    /** For live integrations, require upstream-defined atomic checkpoints instead of optimistic double-inspection. */
    requireAtomicCheckpoint?: boolean;
    /** Optional journal implementation; defaults to durable browser journal when a stable resource ID is provided. */
    journal?: RecoveryJournal;
}
export type RecoveryStage = "decrypting" | "inspecting-target" | "preflight" | "capturing-rollback" | "restoring" | "restarting" | "stabilizing" | "verifying" | "rolling-back" | "complete";
export interface RecoveryProgressEvent {
    stage: RecoveryStage;
    detail: string;
}
export type RecoveryProgressCallback = (event: RecoveryProgressEvent) => void;
export declare class FiberContinuity {
    private readonly adapter;
    private readonly stability;
    private readonly journal;
    private readonly requireAtomicCheckpoint;
    constructor(adapter: FiberAdapter, options?: FiberContinuityOptions);
    inspect(): Promise<FiberSnapshot>;
    getInterruptedRecovery(): TransactionMarker | null;
    /** Only for the deterministic demo environment; NOT a production unlock mechanism. */
    clearDemoRecoveryJournal(): void;
    private exclusive;
    private assertNoInterruptedTransaction;
    private createConsistentCheckpoint;
    private assertNativeBytes;
    createBackup(password: string): Promise<RecoveryArchive>;
    private preflightDecoded;
    preflight(archive: RecoveryArchive, password: string): Promise<RecoveryPreflight>;
    private assertPreflightSafe;
    private waitForStableRecovery;
    private prepareRollback;
    private mark;
    private quarantine;
    private verifyRollback;
    private rollbackAfterFailure;
    restore(archive: RecoveryArchive, password: string, progress?: RecoveryProgressCallback): Promise<RecoveryReport>;
}
