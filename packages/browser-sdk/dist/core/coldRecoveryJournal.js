export const coldJournalKey = (profile) => `fiber-continuity-v08-testnet-quarantine:${profile}`;
const legacyJournalKey = (profile) => `fiber-continuity-v07-testnet-quarantine:${profile}`;
function validate(j, profile) {
    if (!j || typeof j !== "object")
        throw new Error("Invalid persistent recovery journal. Do not start the profile.");
    const r = j;
    if (r.format !== "fiber-continuity-cold-journal" || r.version !== 1 || r.profile !== profile ||
        !["mutating", "readback-verified", "restart-verified"].includes(String(r.stage)) ||
        typeof r.database !== "string" || !r.database || typeof r.nodeId !== "string" || !r.nodeId ||
        typeof r.backupChecksum !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(r.backupChecksum) ||
        typeof r.createdAt !== "string" || !Number.isFinite(Date.parse(r.createdAt)) ||
        typeof r.updatedAt !== "string" || !Number.isFinite(Date.parse(r.updatedAt))) {
        throw new Error("Invalid persistent recovery journal. Leave the database offline for manual investigation.");
    }
}
export function readColdJournal(profile, storage = localStorage) {
    // An interrupted v0.7 restore has no trusted checksum metadata. Never silently
    // bypass its quarantine during an app upgrade: manual investigation is needed.
    if (storage.getItem(legacyJournalKey(profile)) !== null) {
        throw new Error("Unresolved v0.7 recovery quarantine exists. Investigate it manually; this release cannot auto-upgrade that journal.");
    }
    const raw = storage.getItem(coldJournalKey(profile));
    if (raw === null)
        return null;
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        throw new Error("Corrupt recovery journal: cannot safely start or restore this profile.");
    }
    validate(parsed, profile);
    return parsed;
}
export function beginColdRestore(input, storage = localStorage) {
    const existing = readColdJournal(input.profile, storage);
    if (existing && existing.stage !== "restart-verified") {
        throw new Error(`Recovery journal is ${existing.stage}; verify existing restored bytes before attempting another operation.`);
    }
    const now = new Date().toISOString();
    const journal = {
        format: "fiber-continuity-cold-journal", version: 1, ...input,
        stage: "mutating", createdAt: now, updatedAt: now
    };
    validate(journal, input.profile);
    storage.setItem(coldJournalKey(input.profile), JSON.stringify(journal));
    return journal;
}
/** Only call this AFTER a full cold readback checksum matches the authenticated dump. */
export function recordColdReadback(input, storage = localStorage) {
    const previous = readColdJournal(input.profile, storage);
    if (!previous || previous.stage === "restart-verified" ||
        previous.database !== input.database || previous.nodeId !== input.nodeId ||
        previous.backupChecksum !== input.backupChecksum) {
        throw new Error("Recovery journal does not match this archive/profile. Keep the node offline.");
    }
    const next = { ...previous, stage: "readback-verified", updatedAt: new Date().toISOString() };
    storage.setItem(coldJournalKey(input.profile), JSON.stringify(next));
    return next;
}
/** Restart is not a proof of peer/channel safety. This is a zero-channel testnet milestone only. */
export function recordColdRestart(profile, storage = localStorage) {
    const previous = readColdJournal(profile, storage);
    if (!previous || previous.stage !== "readback-verified") {
        throw new Error("Readback verification is required before completing a recovery journal.");
    }
    const next = { ...previous, stage: "restart-verified", updatedAt: new Date().toISOString() };
    storage.setItem(coldJournalKey(profile), JSON.stringify(next));
    return next;
}
const movedKey = (nodeId) => `fiber-continuity-moved:${nodeId.replace(/^0x/i, "").toLowerCase()}`;
/** Records that this identity now lives on another device, so this browser refuses to start it again. */
export function markNodeMoved(nodeId, storage = localStorage) { storage.setItem(movedKey(nodeId), new Date().toISOString()); }
/** Covers this browser only: other devices, or cleared site data, are not protected. */
export function assertNotMoved(nodeId, storage = localStorage) {
    if (storage.getItem(movedKey(nodeId)) !== null)
        throw new Error("This node was moved to another device. Starting it here too could corrupt its state.");
}
export function assertStartAllowed(profile, recoveryRestart = false, storage = localStorage) {
    const j = readColdJournal(profile, storage);
    if (!j || j.stage === "restart-verified") {
        if (recoveryRestart)
            throw new Error("No pending verified restore exists to restart.");
        return;
    }
    if (recoveryRestart && j.stage === "readback-verified")
        return;
    throw new Error(`Recovery is ${j.stage}. Stay offline and use the explicit archive readback/resume workflow.`);
}
