import { type FiberLike } from '../adapters/FiberJsAdapter.js';
import type { RecoveryClient } from './index.js';
export { inspectBrowserRecoveryReadiness, verifyCkbTestnetRpc, assertSafeRpcUrl } from '../core/testnetReadiness.js';
export type { BrowserRecoveryReadiness, TestnetRpcCheck } from '../core/testnetReadiness.js';
export type { FiberLike };
export interface TestnetObserverOptions {
    fiber: FiberLike;
    version: string;
    networkIdentity: string;
}
/** No verified browser runtime is admitted in this release. Version labels alone are not proof. */
export declare function getRuntimeSupport(version: string): Readonly<{
    mode: "testnet-observation";
    recoveryEnabled: false;
    reason: "Fiber JS 0.9.1 has no verified completed-writes shutdown barrier." | "This observer is read-only. Use @fibercontinuity/browser-sdk/fiber-testnet for stopped zero-channel Testnet recovery." | "This exact runtime artifact and storage contract have not been validated.";
}>;
/** Read-only inspection of a developer-owned Testnet provider. Never exports or mutates its database.
 * Host must independently establish that the provider is actually connected to Testnet.
 */
export declare function createTestnetObserver(options: TestnetObserverOptions): RecoveryClient;
