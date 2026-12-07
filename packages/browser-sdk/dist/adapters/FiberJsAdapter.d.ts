import type { FiberAdapter, RecoveryStabilityOptions } from "./FiberAdapter.js";
import type { FiberSnapshot, InvoiceSnapshot, NetworkName, PaymentSnapshot, RecordCoverage, RestoreTargetAssessment } from "../core/types.js";
export interface FiberLike {
    invokeCommand(method: string, params: unknown[]): Promise<unknown>;
}
export interface NativeRecoveryHooks {
    exportBackup(): Promise<Uint8Array>;
    /** Same-point-in-time snapshot + bytes, provided by native integration. */
    createCheckpoint?(): Promise<{
        snapshot: FiberSnapshot;
        nativeBackup: Uint8Array;
    }>;
    restoreBackup(data: Uint8Array): Promise<void>;
    inspectRestoreTarget?(source: FiberSnapshot): Promise<FiberSnapshot>;
    prepareColdRestore?(source: FiberSnapshot, target: FiberSnapshot): Promise<void>;
    restartAfterRestore?(): Promise<void>;
    /** Must protect the complete native restoration workflow against external workers/processes. */
    acquireExclusiveRecoveryLease?(): Promise<() => void | Promise<void>>;
    /** Only set when the upstream runtime guarantees safe rollback of restored channel state. */
    supportsSafeRollback?: boolean;
}
/** Host-verified exhaustive history. Never infer an empty history from a failed/absent RPC. */
export interface InspectedRecords<T> {
    coverage: Exclude<RecordCoverage, "unavailable">;
    records: T[];
}
export interface FiberJsAdapterOptions {
    fiber: FiberLike;
    /** Must describe the actual running Fiber build. FiberContinuity never assumes a version. */
    version: string;
    network: NetworkName;
    /** Stable network/genesis identity supplied by the host integration. */
    networkIdentity: string;
    /** Persistent IndexedDB/storage profile name. Must be stable and unique per target. */
    recoveryResourceId?: string;
    /** Upper bound for each node_info/list_channels RPC inspection call, in milliseconds. */
    inspectionTimeoutMs?: number;
    recovery?: NativeRecoveryHooks;
    /** Optional supported host-specific exhaustive payment inspection, not guessed Fiber RPC methods. */
    inspectPayments?: () => Promise<InspectedRecords<PaymentSnapshot>>;
    /** Optional supported host-specific exhaustive invoice inspection, not guessed Fiber RPC methods. */
    inspectInvoices?: () => Promise<InspectedRecords<InvoiceSnapshot>>;
    /** Strongly recommended for live restores; otherwise ambiguous targets fail closed. */
    assessRestoreTarget?: (expected: FiberSnapshot, current: FiberSnapshot) => Promise<RestoreTargetAssessment>;
    /** Optional Fiber-aware reconnect/reconciliation readiness hook. */
    waitForRecoveryStable?: (expected: FiberSnapshot, options: RecoveryStabilityOptions) => Promise<FiberSnapshot>;
}
export declare class FiberJsAdapter implements FiberAdapter {
    private readonly options;
    readonly name = "fiber-js";
    get recoveryResourceId(): string | undefined;
    get supportsSafeRollback(): boolean;
    get readinessSupported(): boolean;
    get checkpointSupported(): boolean;
    createRecoveryCheckpoint(): Promise<{
        snapshot: FiberSnapshot;
        nativeBackup: Uint8Array;
    }>;
    acquireRecoveryLease(): Promise<() => void | Promise<void>>;
    constructor(options: FiberJsAdapterOptions);
    private invokeBounded;
    private withInspectionDeadline;
    inspect(): Promise<FiberSnapshot>;
    inspectRestoreTarget(source: FiberSnapshot): Promise<FiberSnapshot>;
    prepareColdRestore(source: FiberSnapshot, target: FiberSnapshot): Promise<void>;
    exportNativeBackup(): Promise<Uint8Array>;
    restoreNativeBackup(data: Uint8Array): Promise<void>;
    restartAfterRestore(): Promise<void>;
    assessRestoreTarget(expected: FiberSnapshot, current: FiberSnapshot): Promise<RestoreTargetAssessment>;
    waitForRecoveryStable(expected: FiberSnapshot, options: RecoveryStabilityOptions): Promise<FiberSnapshot>;
}
