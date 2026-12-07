import { DemoFiberAdapter } from '../adapters/DemoFiberAdapter.js';
import { FiberContinuity } from '../core/continuity.js';
import { ContinuityError } from '../core/errors.js';
import { decryptArchive, parseArchive, MAX_ARCHIVE_JSON_BYTES } from '../core/archive.js';
export { ContinuityError, parseArchive, MAX_ARCHIVE_JSON_BYTES };
export const SDK_VERSION = '1.1.0';
export function isSafePreflight(value) {
    return value.networkMatches && value.compatibility.status === 'supported' && value.targetSafety.status === 'safe';
}
/** Minimal public evidence: intentionally excludes snapshots, node IDs, raw error text and archive contents. */
export function publicRecoverySummary(report, support) {
    return { schema: 'fibercontinuity-sdk-summary-v1', sdkVersion: SDK_VERSION, mode: support.mode,
        overall: report.overall, checkedAt: report.checkedAt,
        checks: report.checks.map(({ status }) => ({ status })), fundedChannelRecoveryVerified: false };
}
// The public preview deliberately requires a completely empty simulated target.
// Leave the original application adapter's idempotent same-state behavior unchanged.
class SdkDemoAdapter extends DemoFiberAdapter {
    async assessRestoreTarget(expected, current) {
        if (current.channels.length || current.payments.length || current.invoices.length) {
            return { status: 'blocked', reason: 'Occupied simulated target: restore requires an empty target.' };
        }
        return super.assessRestoreTarget(expected, current);
    }
}
/** Creates a self-contained deterministic simulation, never a real Fiber node. */
export function createRecoveryClient() {
    const adapter = new SdkDemoAdapter();
    const engine = new FiberContinuity(adapter);
    const support = Object.freeze({ mode: 'simulation', recoveryEnabled: true,
        reason: 'Synthetic records only; no real funds or Fiber storage.' });
    let active = false;
    async function run(operation) {
        if (active)
            throw new ContinuityError('OPERATION_CONFLICT', 'A recovery operation is already active.');
        active = true;
        try {
            return await operation();
        }
        finally {
            active = false;
        }
    }
    return Object.freeze({ support, inspect: () => engine.inspect(),
        createBackup: (password) => run(() => engine.createBackup(password)),
        authenticate: (archive, password) => run(async () => { await decryptArchive(archive, password); }),
        preflight: (archive, password) => run(() => engine.preflight(archive, password)),
        restore: (archive, password, progress) => run(() => engine.restore(archive, password, progress)),
        simulateLoss: () => {
            if (active)
                throw new ContinuityError('OPERATION_CONFLICT', 'Wait for the active recovery operation.');
            adapter.simulateBrowserStateLoss();
        } });
}
