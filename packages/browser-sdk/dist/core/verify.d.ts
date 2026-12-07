import type { FiberSnapshot, RecoveryReport } from "./types.js";
/** Canonical state representation used only for consistency/stability checks. */
export declare function comparableSnapshot(snapshot: FiberSnapshot): string;
export declare function verifyRecovery(before: FiberSnapshot, after: FiberSnapshot): RecoveryReport;
