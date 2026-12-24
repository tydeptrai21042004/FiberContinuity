declare const FORMAT = "fiber-continuity-indexeddb-cold";
type Primitive = null | boolean | string;
type Encoded = Primitive | {
    t: "number";
    v: number;
} | {
    t: "undefined";
} | {
    t: "bigint";
    v: string;
} | {
    t: "date";
    v: string;
} | {
    t: "binary";
    type: string;
    v: string;
} | {
    t: "array";
    v: Encoded[];
} | {
    t: "object";
    v: [string, Encoded][];
} | {
    t: "map";
    v: [Encoded, Encoded][];
} | {
    t: "set";
    v: Encoded[];
};
interface StoreSchema {
    name: string;
    keyPath: string | string[] | null;
    autoIncrement: false;
    indexes: {
        name: string;
        keyPath: string | string[];
        unique: boolean;
        multiEntry: boolean;
    }[];
    entries: {
        key: Encoded;
        value: Encoded;
    }[];
}
export interface ColdDatabaseDump {
    format: typeof FORMAT;
    version: 1;
    database: string;
    databaseVersion: number;
    stores: StoreSchema[];
    checksum: string;
}
/**
 * An IndexedDB database name is an opaque DOMString, NOT a filesystem path.
 * Fiber 0.9.1 derives its database name from the supplied profile prefix and
 * its storage path; that name may legitimately contain '/' or other printable
 * punctuation. Restrict length/control characters, not path separators.
 *
 * Profile ownership and whole-database identity are checked separately by
 * ManagedFiberTestnetHost and validateCore (exact dump.database match).
 */
export declare function assertColdDatabaseName(name: unknown): asserts name is string;
export declare class IndexedDbColdStore {
    readonly databaseName: string;
    private readonly assertOffline;
    constructor(databaseName: string, assertOffline: () => Promise<void>);
    private existing;
    presence(): Promise<"absent" | "empty" | "occupied">;
    exportBytes(): Promise<Uint8Array>;
    /**
     * Require two consecutive matching *complete* stopped-database snapshots.
     * The WASM worker may finish residual writes shortly after stop(); bounded
     * re-reading accommodates this without accepting mismatched snapshots.
     * At most five reads are permitted, all under the caller's exclusive lease.
     * This is NOT an upstream durable-flush guarantee, and funded profiles remain
     * unsupported even if two snapshots happen to agree.
     */
    exportStableBytes(): Promise<{
        bytes: Uint8Array;
        dump: ColdDatabaseDump;
    }>;
    validateBytes(bytes: Uint8Array): Promise<ColdDatabaseDump>;
    /**
     * Only absent or EMPTY profiles can be replaced. This method is not a rollback
     * mechanism and never deletes an occupied database. The host must independently
     * fence writers during the entire call, including the post-write verification.
     */
    restoreBytes(bytes: Uint8Array): Promise<void>;
}
export {};
