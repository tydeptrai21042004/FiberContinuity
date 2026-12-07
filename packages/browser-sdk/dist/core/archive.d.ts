import type { FiberSnapshot, RecoveryArchive } from "./types.js";
/** Browser-oriented guardrails. Base64/JSON copies can use several times the raw backup size in memory. */
export declare const MAX_CIPHERTEXT_BYTES: number;
export declare const MAX_ARCHIVE_JSON_BYTES: number;
export declare const MAX_NATIVE_BACKUP_BYTES: number;
export declare function assertSnapshot(snapshot: unknown): asserts snapshot is FiberSnapshot;
export declare function createArchive(snapshot: FiberSnapshot, nativeBackup: Uint8Array, password: string): Promise<RecoveryArchive>;
export declare function validateArchive(archive: RecoveryArchive): Promise<void>;
export declare function decryptArchive(archive: RecoveryArchive, password: string): Promise<{
    snapshot: FiberSnapshot;
    nativeBackup: Uint8Array;
}>;
export declare function parseArchive(json: string): RecoveryArchive;
