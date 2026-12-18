import { describe, it, expect } from "vitest";
import { assertFiber0101StorageContract, assertPinnedFiberStorageContract } from "../src/adapters/Fiber0101StorageContract";
import { getRuntimeSupport } from "../src/sdk/fiber-wasm";
import { assessCompatibility } from "../src/core/compatibility";
import type { ColdDatabaseDump } from "../src/adapters/IndexedDbColdStore";
const known = (): ColdDatabaseDump => ({
  format: "fiber-continuity-indexeddb-cold", version: 1,
  database: "fc-testnet-v0101-fixture", databaseVersion: 1, checksum: "fixture",
  stores: [{ name: "main-store", keyPath: null, autoIncrement: false,
    indexes: [{ name: "key", keyPath: "key", unique: true, multiEntry: false }], entries: [] }]
});
describe("Fiber JS 0.10.1 storage and release gates", () => {
  it("accepts source-reviewed physical schema, refuses changed versions and stores", () => {
    expect(() => assertFiber0101StorageContract(known())).not.toThrow();
    const bad = known(); bad.databaseVersion = 2;
    expect(() => assertFiber0101StorageContract(bad)).toThrow(/schema/);
    const badIndex = known(); badIndex.stores[0].indexes[0].unique = false;
    expect(() => assertFiber0101StorageContract(badIndex)).toThrow(/schema/);
  });
  it("does not admit an unknown runtime or cross-version archive", () => {
    expect(() => assertPinnedFiberStorageContract("0.10.2", known())).toThrow(/Unsupported/);
    expect(assessCompatibility("0.9.1","0.10.1").status).toBe("review");
  });
  it("does not enable real SDK mutation on the candidate runtime", () => {
    expect(getRuntimeSupport("0.10.1").recoveryEnabled).toBe(false);
  });
});
