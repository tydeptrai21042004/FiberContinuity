/**
 * REAL backup, restore and device migration for a stopped, zero-channel Fiber Testnet node.
 * Uses @nervosnetwork/fiber-js 0.10.1 (peer dependency) inside a cross-origin-isolated page.
 * Nodes with any channel are refused. Mainnet is refused. This is not funded-channel recovery.
 */
import { ManagedFiberTestnetHost, PINNED_FIBER_VERSION } from '../adapters/ManagedFiberTestnetHost.js';
import { assertFiber0101StorageContract } from '../adapters/Fiber0101StorageContract.js';
import { createArchive, decryptArchive } from '../core/archive.js';
import { beginColdRestore, readColdJournal, recordColdReadback, recordColdRestart } from '../core/coldRecoveryJournal.js';
import { ContinuityError } from '../core/errors.js';
export { PINNED_FIBER_VERSION };
export const ZERO_CHANNEL_ACKNOWLEDGEMENT = 'stopped-zero-channel-testnet-only';
const fail = (code, message) => { throw new ContinuityError(code, message); };
function info(s) {
    if (s.capabilities.channels === 'unavailable' || s.channels.length !== 0)
        fail('CHANNELS_PRESENT', 'Only a node with zero channels is supported.');
    return { nodeId: s.nodeId, channels: 0, runtime: PINNED_FIBER_VERSION };
}
export async function createTestnetNode(options) {
    if (options.acknowledge !== ZERO_CHANNEL_ACKNOWLEDGEMENT)
        fail('ACKNOWLEDGEMENT_REQUIRED', 'Set acknowledge to ZERO_CHANNEL_ACKNOWLEDGEMENT to confirm the limits of this API.');
    const host = await ManagedFiberTestnetHost.create({ prefix: options.profile, fiberKeyHex: options.fiberKeyHex, ckbKeyHex: options.ckbKeyHex, ckbRpcUrl: options.ckbRpcUrl });
    let active = false, restored = null;
    async function exclusive(task) {
        if (active)
            fail('OPERATION_CONFLICT', 'Another node operation is still running.');
        active = true;
        try {
            return await task();
        }
        finally {
            active = false;
        }
    }
    return {
        get running() { return host.running; },
        start: () => exclusive(async () => info(await host.start())),
        stop: () => exclusive(() => host.stop()),
        backup: password => exclusive(async () => {
            if (host.running || !host.snapshot)
                fail('NODE_NOT_STOPPED', 'Start the node once, then stop it before a backup.');
            info(host.snapshot);
            const bytes = await host.withColdStore(async (store) => { const s = await store.exportStableBytes(); assertFiber0101StorageContract(s.dump); return s.bytes; });
            return createArchive(host.snapshot, bytes, password);
        }),
        restore: (archive, password) => exclusive(async () => {
            if (host.running)
                fail('NODE_RUNNING', 'Stop the node before a restore.');
            const { snapshot, nativeBackup } = await decryptArchive(archive, password);
            info(snapshot);
            if (!host.databaseName)
                await host.adoptColdRecoveryProfile(nativeBackup, snapshot);
            else if (host.nodeId !== snapshot.nodeId || host.networkIdentity !== snapshot.networkIdentity)
                fail('ARCHIVE_MISMATCH', 'This archive belongs to a different node or configuration.');
            const checksum = await host.withColdStore(async (store) => { const d = await store.validateBytes(nativeBackup); assertFiber0101StorageContract(d); return d.checksum; });
            const meta = { profile: host.prefix, database: host.databaseName, nodeId: host.nodeId, backupChecksum: checksum };
            const journal = readColdJournal(host.prefix), pending = journal !== null && journal.stage !== 'restart-verified';
            if (pending && (journal.backupChecksum !== checksum || journal.nodeId !== meta.nodeId || journal.database !== meta.database))
                fail('INTERRUPTED_OTHER_RESTORE', 'An unfinished restore of a different archive exists for this profile.');
            const state = await host.withColdStore(store => store.presence());
            if (state === 'occupied' && !pending)
                fail('TARGET_OCCUPIED', 'This profile already contains a node. It is never overwritten.');
            if (state !== 'occupied') {
                if (journal?.stage === 'readback-verified')
                    fail('RESTORED_DATA_MISSING', 'Data that was already verified is gone. Investigate before writing again.');
                if (!pending)
                    beginColdRestore(meta);
                await host.withColdStore(store => store.restoreBytes(nativeBackup));
            }
            const check = await host.verifyRestoredBytes(nativeBackup);
            recordColdReadback(meta);
            restored = { bytes: nativeBackup, nodeId: snapshot.nodeId };
            return { nodeId: snapshot.nodeId, resumed: pending, bytes: check.bytes };
        }),
        retire: () => exclusive(async () => { if (host.running)
            fail('NODE_RUNNING', 'Stop the node first.'); host.retire(); }),
        startRestored: () => exclusive(async () => {
            if (!restored)
                return fail('RESTORE_REQUIRED', 'Call restore() on this page first.');
            await host.verifyRestoredBytes(restored.bytes);
            const result = info(await host.start(true));
            if (result.nodeId !== restored.nodeId) {
                await host.stop();
                fail('IDENTITY_MISMATCH', 'The restarted node has a different identity.');
            }
            recordColdRestart(host.prefix);
            restored = null;
            return result;
        })
    };
}
