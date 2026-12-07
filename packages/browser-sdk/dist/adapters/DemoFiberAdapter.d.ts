import type { FiberAdapter, RecoveryCheckpoint, RecoveryStabilityOptions } from "./FiberAdapter.js";
import type { FiberSnapshot, RestoreTargetAssessment } from "../core/types.js";
export type DemoFaultScenario = "state-loss" | "stale-state" | "foreign-node" | "network-mismatch";
export declare class DemoFiberAdapter implements FiberAdapter {
    readonly name = "demo-fiber-0.9.1";
    readonly supportsSafeRollback: boolean;
    readonly checkpointSupported = true;
    readonly readinessSupported = true;
    private state;
    private snapshotFrom;
    inspect(): Promise<FiberSnapshot>;
    exportNativeBackup(): Promise<Uint8Array>;
    createRecoveryCheckpoint(): Promise<RecoveryCheckpoint>;
    restoreNativeBackup(data: Uint8Array): Promise<void>;
    restartAfterRestore(): Promise<void>;
    assessRestoreTarget(expected: FiberSnapshot, current: FiberSnapshot): Promise<RestoreTargetAssessment>;
    waitForRecoveryStable(_expected: FiberSnapshot, _options: RecoveryStabilityOptions): Promise<FiberSnapshot>;
    applyFaultScenario(scenario: DemoFaultScenario): void;
    simulateBrowserStateLoss(): void;
    reset(): void;
}
