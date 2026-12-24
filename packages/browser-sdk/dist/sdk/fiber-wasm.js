import { FiberJsAdapter } from '../adapters/FiberJsAdapter.js';
import { ContinuityError } from '../core/errors.js';
export { inspectBrowserRecoveryReadiness, verifyCkbTestnetRpc, assertSafeRpcUrl } from '../core/testnetReadiness.js';
/** No verified browser runtime is admitted in this release. Version labels alone are not proof. */
export function getRuntimeSupport(version) {
    return Object.freeze({ mode: 'testnet-observation', recoveryEnabled: false,
        reason: version === '0.9.1'
            ? 'Fiber JS 0.9.1 has no verified completed-writes shutdown barrier.'
            : version === '0.10.1'
                ? 'This observer is read-only. Use @fibercontinuity/browser-sdk/fiber-testnet for stopped zero-channel Testnet recovery.'
                : 'This exact runtime artifact and storage contract have not been validated.' });
}
/** Read-only inspection of a developer-owned Testnet provider. Never exports or mutates its database.
 * Host must independently establish that the provider is actually connected to Testnet.
 */
export function createTestnetObserver(options) {
    if (!options.version.trim() || !options.networkIdentity.trim() || options.networkIdentity.trim().toLowerCase() === 'unknown') {
        throw new ContinuityError('RUNTIME_IDENTITY_REQUIRED', 'Supply the exact runtime version and verified Testnet network identity.');
    }
    const support = getRuntimeSupport(options.version);
    const adapter = new FiberJsAdapter({ fiber: options.fiber, version: options.version,
        network: 'testnet', networkIdentity: options.networkIdentity });
    const blocked = async () => { throw new ContinuityError('RUNTIME_NOT_VERIFIED', support.reason); };
    return Object.freeze({ support, inspect: () => adapter.inspect(), createBackup: blocked,
        authenticate: blocked, preflight: blocked, restore: blocked });
}
