import { DemoFiberAdapter } from '../adapters/DemoFiberAdapter';
import { FiberContinuity, type RecoveryProgressCallback } from '../core/continuity';
import { ContinuityError } from '../core/errors';
import { decryptArchive, parseArchive, MAX_ARCHIVE_JSON_BYTES } from '../core/archive';
import type { FiberSnapshot, RecoveryArchive, RecoveryPreflight, RecoveryReport, RestoreTargetAssessment } from '../core/types';

export { ContinuityError, parseArchive, MAX_ARCHIVE_JSON_BYTES };
export type { FiberSnapshot, RecoveryArchive, RecoveryPreflight, RecoveryReport, RecoveryProgressCallback };
export const SDK_VERSION = '1.1.0';
export type RecoveryMode = 'simulation' | 'testnet-observation';
export interface RuntimeSupport { mode: RecoveryMode; recoveryEnabled: boolean; reason: string }
export interface RecoveryClient {
  readonly support: Readonly<RuntimeSupport>;
  inspect(): Promise<FiberSnapshot>;
  createBackup(password: string): Promise<RecoveryArchive>;
  authenticate(archive: RecoveryArchive, password: string): Promise<void>;
  preflight(archive: RecoveryArchive, password: string): Promise<RecoveryPreflight>;
  restore(archive: RecoveryArchive, password: string, progress?: RecoveryProgressCallback): Promise<RecoveryReport>;
}
export interface DemoRecoveryClient extends RecoveryClient {
  simulateLoss(): void;
}
export function isSafePreflight(value: RecoveryPreflight): boolean {
  return value.networkMatches && value.compatibility.status === 'supported' && value.targetSafety.status === 'safe';
}
/** Minimal public evidence: intentionally excludes snapshots, node IDs, raw error text and archive contents. */
export function publicRecoverySummary(report: RecoveryReport, support: RuntimeSupport) {
  return { schema: 'fibercontinuity-sdk-summary-v1', sdkVersion: SDK_VERSION, mode: support.mode,
    overall: report.overall, checkedAt: report.checkedAt,
    checks: report.checks.map(({status}) => ({status})), fundedChannelRecoveryVerified: false as const };
}
// The public preview deliberately requires a completely empty simulated target.
// Leave the original application adapter's idempotent same-state behavior unchanged.
class SdkDemoAdapter extends DemoFiberAdapter {
  override async assessRestoreTarget(expected: FiberSnapshot, current: FiberSnapshot): Promise<RestoreTargetAssessment> {
    if (current.channels.length || current.payments.length || current.invoices.length) {
      return {status: 'blocked', reason: 'Occupied simulated target: restore requires an empty target.'};
    }
    return super.assessRestoreTarget(expected, current);
  }
}
/** Creates a self-contained deterministic simulation, never a real Fiber node. */
export function createRecoveryClient(): DemoRecoveryClient {
  const adapter = new SdkDemoAdapter();
  const engine = new FiberContinuity(adapter);
  const support = Object.freeze({mode: 'simulation' as const, recoveryEnabled: true,
    reason: 'Synthetic records only; no real funds or Fiber storage.'});
  let active = false;
  async function run<T>(operation: () => Promise<T>): Promise<T> {
    if (active) throw new ContinuityError('OPERATION_CONFLICT', 'A recovery operation is already active.');
    active = true;
    try { return await operation(); } finally { active = false; }
  }
  return Object.freeze({support, inspect: () => engine.inspect(),
    createBackup: (password: string) => run(() => engine.createBackup(password)),
    authenticate: (archive: RecoveryArchive, password: string) => run(async () => { await decryptArchive(archive, password); }),
    preflight: (archive: RecoveryArchive, password: string) => run(() => engine.preflight(archive, password)),
    restore: (archive: RecoveryArchive, password: string, progress?: RecoveryProgressCallback) => run(() => engine.restore(archive, password, progress)),
    simulateLoss: () => {
      if (active) throw new ContinuityError('OPERATION_CONFLICT', 'Wait for the active recovery operation.');
      adapter.simulateBrowserStateLoss();
    }
  });
}
