import { ContinuityError } from "./errors.js";
export class MemoryRecoveryJournal {
    marker = null;
    read() { return this.marker ? { ...this.marker } : null; }
    write(marker) { this.marker = { ...marker }; }
    clear() { this.marker = null; }
}
/** Browser durable marker, stored separately from volatile UI state. Storage errors fail closed. */
export class BrowserRecoveryJournal {
    storage;
    key;
    constructor(resourceId, storage) {
        this.storage = storage;
        if (!resourceId || resourceId.length > 256 || !/^[a-zA-Z0-9._:-]+$/.test(resourceId)) {
            throw new ContinuityError("INVALID_RESOURCE_ID", "Invalid recovery storage resource identifier.");
        }
        this.key = `fiber-continuity:recovery:v1:${resourceId}`;
    }
    read() {
        try {
            const raw = this.storage.getItem(this.key);
            if (raw === null)
                return null;
            const value = JSON.parse(raw);
            if (!isMarker(value))
                throw new Error("Invalid transaction journal record.");
            return value;
        }
        catch {
            throw new ContinuityError("JOURNAL_UNAVAILABLE", "Recovery journal cannot be read safely. Restore is blocked.", true);
        }
    }
    write(marker) {
        if (!isMarker(marker))
            throw new ContinuityError("JOURNAL_INVALID", "Invalid recovery transaction marker.");
        try {
            this.storage.setItem(this.key, JSON.stringify(marker));
            if (this.storage.getItem(this.key) !== JSON.stringify(marker))
                throw new Error("Journal persistence failed.");
        }
        catch {
            throw new ContinuityError("JOURNAL_UNAVAILABLE", "Recovery journal could not be durably written. Target must be treated as potentially unsafe.", true);
        }
    }
    clear() {
        try {
            this.storage.removeItem(this.key);
            if (this.storage.getItem(this.key) !== null)
                throw new Error("Journal clear failed.");
        }
        catch {
            throw new ContinuityError("JOURNAL_UNAVAILABLE", "Recovery journal could not be cleared. Manual review is required.", true);
        }
    }
}
function isMarker(value) {
    if (!value || typeof value !== "object")
        return false;
    const marker = value;
    return marker.schemaVersion === 1 && typeof marker.operationId === "string" &&
        /^[a-zA-Z0-9-]{8,80}$/.test(marker.operationId) && typeof marker.startedAt === "string" &&
        !Number.isNaN(Date.parse(marker.startedAt)) &&
        ["prepared", "mutating", "reconciling", "verifying", "quarantined"].includes(marker.stage ?? "");
}
/** Same-adapter instances still share exclusion even when the caller constructs multiple engines. */
const busyAdapters = new WeakSet();
const busyResources = new Set();
export async function withAdapterLock(adapter, resourceId, run, requireBrowserLock = false) {
    if (busyAdapters.has(adapter) || (resourceId && busyResources.has(resourceId)))
        throw new ContinuityError("OPERATION_CONFLICT", "A backup or recovery operation already owns this Fiber adapter.");
    busyAdapters.add(adapter);
    if (resourceId)
        busyResources.add(resourceId);
    try {
        // A per-JS-context Set does not protect another tab/worker. Native hosts also
        // need an independent exclusive storage lease that fences external processes.
        if (requireBrowserLock && typeof window !== "undefined" &&
            (!resourceId || typeof navigator === "undefined" || !navigator.locks?.request)) {
            throw new ContinuityError("BROWSER_LOCK_UNAVAILABLE", "This browser cannot provide the cross-tab Web Lock required for live Fiber recovery. No native operation was started.");
        }
        if (resourceId && typeof navigator !== "undefined" && navigator.locks?.request) {
            return await navigator.locks.request(`fiber-continuity:${resourceId}`, { mode: "exclusive", ifAvailable: true }, async (lock) => {
                if (!lock)
                    throw new ContinuityError("OPERATION_CONFLICT", "Another browser tab owns this recovery target.");
                return run();
            });
        }
        return await run();
    }
    finally {
        busyAdapters.delete(adapter);
        if (resourceId)
            busyResources.delete(resourceId);
    }
}
