/**
 * Testnet-only network admission and browser prerequisites.
 * A reachable HTTPS endpoint is not necessarily a *testnet* endpoint.
 * This module is deliberately read-only: it never sends keys, transactions,
 * payment data or an origin-dependent account identifier to the RPC node.
 */
export interface TestnetRpcCheck {
    chain: "ckb_testnet";
    rpcReachable: true;
    initialBlockDownload: boolean;
    checkedAt: string;
    elapsedMs: number;
}
export interface BrowserRecoveryReadiness {
    isolated: boolean;
    secureContext: boolean;
    webLocks: boolean;
    indexedDbEnumeration: boolean;
    crypto: boolean;
    persistentStorage: boolean | null;
    estimatedFreeBytes: number | null;
    warnings: string[];
    canRun: boolean;
}
export declare function assertSafeRpcUrl(value: string): URL;
/** The caller supplies fetch for deterministic fault and wrong-network tests. */
export declare function verifyCkbTestnetRpc(endpoint: string, fetcher?: typeof fetch, timeoutMs?: number): Promise<TestnetRpcCheck>;
export declare function inspectBrowserRecoveryReadiness(): Promise<BrowserRecoveryReadiness>;
/** This calls the browser persistence API only after explicit user interaction. */
export declare function requestDurableBrowserStorage(): Promise<boolean>;
