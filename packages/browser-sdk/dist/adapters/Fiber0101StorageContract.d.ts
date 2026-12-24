import type { ColdDatabaseDump } from "./IndexedDbColdStore.js";
/** Source-reviewed v0.10.1 DB worker (crates/fiber-wasm-db-worker/src/db.rs):
 * version 1, main-store, explicit keys, unique key index. Same physical schema
 * as 0.9.1 does NOT imply compatible application records or migration.
 * Runtime and network/config identity remain independent mandatory gates.
 */
export declare function assertFiber0101StorageContract(dump: ColdDatabaseDump): void;
export declare function assertPinnedFiberStorageContract(version: string, dump: ColdDatabaseDump): void;
