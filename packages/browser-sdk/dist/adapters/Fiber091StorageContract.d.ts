import type { ColdDatabaseDump } from "./IndexedDbColdStore.js";
/**
 * Pin to the actual v0.9.1 worker schema, not to an assumed arbitrary IDB.
 * Source: nervosnetwork/fiber v0.9.1 crates/fiber-wasm-db-worker/src/db.rs
 *   database version=1, store=main-store, explicit primary keys,
 *   unique index "key" with keyPath "key".
 * Treat ANY deviation as an unsupported storage release and stop cold restore.
 */
export declare function assertFiber091StorageContract(dump: ColdDatabaseDump): void;
