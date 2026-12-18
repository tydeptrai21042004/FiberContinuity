import type { ColdDatabaseDump } from "./IndexedDbColdStore";
import { assertFiber091StorageContract } from "./Fiber091StorageContract";

/** Source-reviewed v0.10.1 DB worker (crates/fiber-wasm-db-worker/src/db.rs):
 * version 1, main-store, explicit keys, unique key index. Same physical schema
 * as 0.9.1 does NOT imply compatible application records or migration.
 * Runtime and network/config identity remain independent mandatory gates.
 */
export function assertFiber0101StorageContract(dump: ColdDatabaseDump): void {
  try { assertFiber091StorageContract(dump); }
  catch { throw new Error("IndexedDB schema does not match the pinned Fiber WASM DB worker v0.10.1 schema."); }
}
export function assertPinnedFiberStorageContract(version: string, dump: ColdDatabaseDump): void {
  if (version === "0.9.1") return assertFiber091StorageContract(dump);
  if (version === "0.10.1") return assertFiber0101StorageContract(dump);
  throw new Error("Unsupported exact Fiber runtime storage contract.");
}
