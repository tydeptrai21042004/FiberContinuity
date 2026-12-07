/** No secrets, snapshots, node identifiers, or rollback bytes may appear in this journal. */
export type TransactionStage = "prepared" | "mutating" | "reconciling" | "verifying" | "quarantined";
export interface TransactionMarker {
    schemaVersion: 1;
    operationId: string;
    startedAt: string;
    stage: TransactionStage;
}
export interface RecoveryJournal {
    read(): TransactionMarker | null;
    write(marker: TransactionMarker): void;
    clear(): void;
}
export declare class MemoryRecoveryJournal implements RecoveryJournal {
    private marker;
    read(): {
        schemaVersion: 1;
        operationId: string;
        startedAt: string;
        stage: TransactionStage;
    } | null;
    write(marker: TransactionMarker): void;
    clear(): void;
}
/** Browser durable marker, stored separately from volatile UI state. Storage errors fail closed. */
export declare class BrowserRecoveryJournal implements RecoveryJournal {
    private readonly storage;
    private readonly key;
    constructor(resourceId: string, storage: Storage);
    read(): TransactionMarker | null;
    write(marker: TransactionMarker): void;
    clear(): void;
}
export declare function withAdapterLock<T>(adapter: object, resourceId: string | undefined, run: () => Promise<T>, requireBrowserLock?: boolean): Promise<T>;
