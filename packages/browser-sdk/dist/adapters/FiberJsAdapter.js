import { UnsupportedCapabilityError } from "../core/errors.js";
import { comparableSnapshot } from "../core/verify.js";
const obj = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
function parseChannelList(value) {
    // A changed/failed RPC must never be interpreted as "zero channels".
    const response = Array.isArray(value) ? value : obj(value).channels;
    if (!Array.isArray(response))
        throw new Error("Fiber inspection failed: list_channels response shape is invalid; channel coverage cannot be established.");
    const wrapper = obj(value);
    // Treat non-boolean pagination flags as ambiguous, not as a zero-channel response.
    if (wrapper.error || (wrapper.has_more !== undefined && wrapper.has_more !== false) ||
        (wrapper.hasMore !== undefined && wrapper.hasMore !== false) ||
        (wrapper.next_cursor !== undefined && wrapper.next_cursor !== null && wrapper.next_cursor !== "") ||
        (wrapper.nextCursor !== undefined && wrapper.nextCursor !== null && wrapper.nextCursor !== "") ||
        (wrapper.next_page !== undefined && wrapper.next_page !== null && wrapper.next_page !== "") ||
        (wrapper.nextPage !== undefined && wrapper.nextPage !== null && wrapper.nextPage !== "")) {
        throw new Error("Fiber inspection failed: list_channels is incomplete, paginated or contains an RPC error.");
    }
    const total = wrapper.total_count ?? wrapper.totalCount;
    if (total !== undefined && (!Number.isSafeInteger(total) || total < response.length || total > response.length)) {
        throw new Error("Fiber inspection failed: reported channel total does not equal enumerated records.");
    }
    if (response.length > 100_000)
        throw new Error("Fiber inspection failed: channel list exceeds safe inspection limits.");
    return response;
}
function optionalString(value) {
    return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}
function requiredString(value, label) {
    const found = optionalString(value);
    if (!found)
        throw new Error(`Fiber inspection failed: ${label} is missing or invalid.`);
    return found;
}
function validateHistory(result, label) {
    const value = obj(result);
    if ((value.coverage !== "full" && value.coverage !== "metadata") || !Array.isArray(value.records) || value.records.length > 100_000) {
        throw new Error(`Fiber inspection failed: ${label} host returned incomplete or invalid history coverage.`);
    }
    const ids = new Set();
    const records = value.records.map((record, index) => {
        const row = obj(record);
        const id = requiredString(row.id, `${label}[${index}] id`);
        const status = requiredString(row.status, `${label}[${index}] status`);
        if (ids.has(id))
            throw new Error(`Fiber inspection failed: duplicate ${label} identifier.`);
        ids.add(id);
        const amount = optionalString(row.amount);
        if (value.coverage === "full" && !amount) {
            throw new Error(`Fiber inspection failed: ${label}[${index}] has no amount despite full coverage.`);
        }
        return { id, status, ...(amount ? { amount } : {}) };
    });
    return { coverage: value.coverage, records };
}
export class FiberJsAdapter {
    options;
    name = "fiber-js";
    get recoveryResourceId() { return this.options.recoveryResourceId; }
    get supportsSafeRollback() { return this.options.recovery?.supportsSafeRollback === true; }
    get readinessSupported() { return typeof this.options.waitForRecoveryStable === "function"; }
    get checkpointSupported() { return typeof this.options.recovery?.createCheckpoint === "function"; }
    async createRecoveryCheckpoint() {
        if (!this.options.recovery?.createCheckpoint) {
            throw new UnsupportedCapabilityError("Live Fiber recovery requires a consistent native snapshot/checkpoint hook.");
        }
        return this.options.recovery.createCheckpoint();
    }
    async acquireRecoveryLease() {
        if (!this.options.recovery?.acquireExclusiveRecoveryLease) {
            throw new UnsupportedCapabilityError("Live Fiber recovery requires an upstream-exclusive storage lease.");
        }
        return this.options.recovery.acquireExclusiveRecoveryLease();
    }
    constructor(options) {
        this.options = options;
        if (!options.version.trim())
            throw new Error("FiberJsAdapter requires the actual running Fiber version.");
        if (!options.networkIdentity.trim())
            throw new Error("FiberJsAdapter requires a stable network identity.");
        const ms = options.inspectionTimeoutMs ?? 15_000;
        if (!Number.isInteger(ms) || ms < 250 || ms > 120_000) {
            throw new Error("Fiber RPC inspection timeout must be between 250 and 120000 ms.");
        }
    }
    async invokeBounded(method, params) {
        return this.withInspectionDeadline(() => this.options.fiber.invokeCommand(method, params), `Fiber RPC ${method}`);
    }
    async withInspectionDeadline(task, label) {
        const timeoutMs = this.options.inspectionTimeoutMs ?? 15_000;
        let timer;
        try {
            return await Promise.race([
                Promise.resolve().then(task),
                new Promise((_resolve, reject) => {
                    timer = setTimeout(() => reject(new Error(`${label} exceeded ${timeoutMs} ms inspection timeout.`)), timeoutMs);
                })
            ]);
        }
        finally {
            if (timer)
                clearTimeout(timer);
        }
    }
    async inspect() {
        const [nodeRaw, channelsRaw, paymentsRaw, invoicesRaw] = await Promise.all([
            this.invokeBounded("node_info", []),
            this.invokeBounded("list_channels", [{}]),
            this.options.inspectPayments
                ? this.withInspectionDeadline(this.options.inspectPayments, "Payment inspection") : Promise.resolve(undefined),
            this.options.inspectInvoices
                ? this.withInspectionDeadline(this.options.inspectInvoices, "Invoice inspection") : Promise.resolve(undefined)
        ]);
        if (!nodeRaw || typeof nodeRaw !== "object" || Array.isArray(nodeRaw)) {
            throw new Error("Fiber inspection failed: node_info response is invalid.");
        }
        const node = obj(nodeRaw);
        const channelItems = parseChannelList(channelsRaw);
        const channels = channelItems.map((raw, i) => {
            if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
                throw new Error(`Fiber inspection failed: channel[${i}] is not a valid object.`);
            }
            const ch = obj(raw);
            const stateObject = obj(ch.state);
            const localBalance = optionalString(ch.local_balance ?? ch.localBalance);
            const remoteBalance = optionalString(ch.remote_balance ?? ch.remoteBalance);
            return {
                id: requiredString(ch.channel_id ?? ch.id, `channel[${i}] identifier`),
                peer: requiredString(ch.pubkey ?? ch.peer_id, `channel[${i}] peer identity`),
                state: requiredString(typeof ch.state === "string" ? ch.state : stateObject.state_name ?? ch.state_name, `channel[${i}] state`),
                ...(localBalance ? { localBalance } : {}),
                ...(remoteBalance ? { remoteBalance } : {})
            };
        });
        const ids = channels.map((channel) => channel.id);
        if (new Set(ids).size !== ids.length) {
            throw new Error("Fiber inspection failed: list_channels returned duplicate channel identifiers.");
        }
        const channelCoverage = channels.every((channel) => channel.localBalance !== undefined && channel.remoteBalance !== undefined)
            ? "full"
            : "metadata";
        const payments = paymentsRaw === undefined ? undefined : validateHistory(paymentsRaw, "payments");
        const invoices = invoicesRaw === undefined ? undefined : validateHistory(invoicesRaw, "invoices");
        return {
            capturedAt: new Date().toISOString(),
            adapter: this.name,
            fiberVersion: this.options.version.trim(),
            network: this.options.network,
            networkIdentity: this.options.networkIdentity.trim(),
            nodeId: requiredString(node.pubkey ?? node.node_id, "node identity"),
            capabilities: {
                // Fiber 0.9.x list_channels exposes channel identity/state and normally balances.
                // Fall back to metadata if a host/runtime omits either balance field.
                channels: channelCoverage,
                // Only explicit, complete host hooks can claim records are observable.
                payments: payments?.coverage ?? "unavailable",
                invoices: invoices?.coverage ?? "unavailable"
            },
            channels,
            payments: payments?.records ?? [],
            invoices: invoices?.records ?? []
        };
    }
    async inspectRestoreTarget(source) {
        if (!this.options.recovery?.inspectRestoreTarget) {
            return this.inspect();
        }
        return this.options.recovery.inspectRestoreTarget(source);
    }
    async prepareColdRestore(source, target) {
        if (!this.options.recovery?.prepareColdRestore) {
            throw new UnsupportedCapabilityError("Cold recovery requires an offline, empty-target revalidation hook.");
        }
        return this.options.recovery.prepareColdRestore(source, target);
    }
    async exportNativeBackup() {
        if (!this.options.recovery) {
            throw new UnsupportedCapabilityError("No official native backup hook was supplied. FiberContinuity refuses to guess a Fiber storage/backup RPC.");
        }
        return this.options.recovery.exportBackup();
    }
    async restoreNativeBackup(data) {
        if (!this.options.recovery) {
            throw new UnsupportedCapabilityError("No official native restore hook was supplied. Provide the supported Fiber/FNN restore integration explicitly.");
        }
        await this.options.recovery.restoreBackup(data);
    }
    async restartAfterRestore() {
        await this.options.recovery?.restartAfterRestore?.();
    }
    async assessRestoreTarget(expected, current) {
        if (this.options.assessRestoreTarget)
            return this.options.assessRestoreTarget(expected, current);
        if (expected.nodeId === current.nodeId) {
            if (comparableSnapshot(expected) === comparableSnapshot(current)) {
                return { status: "safe", reason: "Target already matches the authenticated backup snapshot." };
            }
            if (current.channels.length > 0) {
                return { status: "review", reason: "Same-identity target has different live channel state. Supply an explicit target-safety hook before overwriting it." };
            }
            return {
                status: "review",
                reason: "Same-identity target differs from the backup; local record visibility cannot establish peer/chain safety. Supply an explicit host target-safety hook."
            };
        }
        if (current.channels.length > 0) {
            return { status: "blocked", reason: "Different target identity has visible channels; destructive restore is blocked." };
        }
        return {
            status: "review",
            reason: "Different target identity cannot be proven safe for overwrite by local inspection alone. Supply assessRestoreTarget from the supported host integration."
        };
    }
    async waitForRecoveryStable(expected, options) {
        if (!this.options.waitForRecoveryStable) {
            throw new UnsupportedCapabilityError("Fiber peer/channel reconciliation must be implemented by the native host before restore.");
        }
        return this.options.waitForRecoveryStable(expected, options);
    }
}
