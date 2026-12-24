/**
 * Fail-closed, persistent, REDACTED recovery journal for the experimental browser lab.
 * Only a verified readback may authorize an explicit restart. This journal is an
 * interruption indicator, NOT a cross-process locking mechanism or safety proof.
 * Removing site data removes this marker, so a separate exclusive Web Lock and
 * target-occupancy guard are always required.
 */
export type ColdRecoveryStage = "mutating" | "readback-verified" | "restart-verified";
export interface ColdRecoveryJournal {
    format: "fiber-continuity-cold-journal";
    version: 1;
    profile: string;
    database: string;
    nodeId: string;
    backupChecksum: string;
    stage: ColdRecoveryStage;
    createdAt: string;
    updatedAt: string;
}
export type JournalStorage = Pick<Storage, "getItem" | "setItem">;
export declare const coldJournalKey: (profile: string) => string;
export declare function readColdJournal(profile: string, storage?: JournalStorage): ColdRecoveryJournal | null;
export declare function beginColdRestore(input: Pick<ColdRecoveryJournal, "profile" | "database" | "nodeId" | "backupChecksum">, storage?: JournalStorage): ColdRecoveryJournal;
/** Only call this AFTER a full cold readback checksum matches the authenticated dump. */
export declare function recordColdReadback(input: Pick<ColdRecoveryJournal, "profile" | "database" | "nodeId" | "backupChecksum">, storage?: JournalStorage): ColdRecoveryJournal;
/** Restart is not a proof of peer/channel safety. This is a zero-channel testnet milestone only. */
export declare function recordColdRestart(profile: string, storage?: JournalStorage): ColdRecoveryJournal;
/** Records that this identity now lives on another device, so this browser refuses to start it again. */
export declare function markNodeMoved(nodeId: string, storage?: JournalStorage): void;
/** Covers this browser only: other devices, or cleared site data, are not protected. */
export declare function assertNotMoved(nodeId: string, storage?: JournalStorage): void;
export declare function assertStartAllowed(profile: string, recoveryRestart?: boolean, storage?: JournalStorage): void;
