import { comparableSnapshot } from "../core/verify.js";
const INITIAL = {
    fiberVersion: "0.9.1",
    network: "testnet",
    networkIdentity: "ckb-testnet-demo-genesis",
    nodeId: "03fc-demo-node-7c4b9e",
    channels: [
        { id: "0xchannel-a1", peer: "02peer-alpha", state: "CHANNEL_READY", localBalance: "450 CKB", remoteBalance: "550 CKB" },
        { id: "0xchannel-b2", peer: "03peer-beta", state: "CHANNEL_READY", localBalance: "120 CKB", remoteBalance: "80 CKB" }
    ],
    payments: [
        { id: "pay-001", status: "SUCCESS", amount: "10 CKB" },
        { id: "pay-002", status: "SUCCESS", amount: "4 CKB" },
        { id: "pay-003", status: "SUCCESS", amount: "1 CKB" }
    ],
    invoices: [
        { id: "inv-001", status: "RECEIVED", amount: "12 CKB" },
        { id: "inv-002", status: "OPEN", amount: "2 CKB" }
    ]
};
const clone = (value) => JSON.parse(JSON.stringify(value));
export class DemoFiberAdapter {
    name = "demo-fiber-0.9.1";
    supportsSafeRollback = true;
    checkpointSupported = true;
    readinessSupported = true;
    state = clone(INITIAL);
    snapshotFrom(state) {
        return {
            capturedAt: new Date().toISOString(),
            adapter: this.name,
            capabilities: {
                channels: "full",
                payments: "full",
                invoices: "full"
            },
            ...clone(state)
        };
    }
    async inspect() {
        return this.snapshotFrom(this.state);
    }
    async exportNativeBackup() {
        return new TextEncoder().encode(JSON.stringify(this.state));
    }
    async createRecoveryCheckpoint() {
        const state = clone(this.state);
        return {
            snapshot: this.snapshotFrom(state),
            nativeBackup: new TextEncoder().encode(JSON.stringify(state))
        };
    }
    async restoreNativeBackup(data) {
        let parsed;
        try {
            parsed = JSON.parse(new TextDecoder().decode(data));
        }
        catch {
            throw new Error("Demo backup is not valid JSON.");
        }
        if (!parsed.nodeId || !parsed.networkIdentity || !parsed.fiberVersion ||
            !Array.isArray(parsed.channels) || !Array.isArray(parsed.payments) || !Array.isArray(parsed.invoices)) {
            throw new Error("Demo backup is invalid.");
        }
        this.state = clone(parsed);
    }
    async restartAfterRestore() {
        await new Promise((resolve) => setTimeout(resolve, 40));
    }
    async assessRestoreTarget(expected, current) {
        const records = current.channels.length + current.payments.length + current.invoices.length;
        if (expected.nodeId === current.nodeId) {
            if (comparableSnapshot(expected) === comparableSnapshot(current)) {
                return { status: "safe", reason: "Demo target already matches the authenticated backup snapshot." };
            }
            return records === 0
                ? { status: "safe", reason: "Demo target retains the source identity but has no recovery records." }
                : { status: "review", reason: "Demo target has same-identity state that differs from the backup; stale overwrite is refused." };
        }
        return records === 0
            ? { status: "safe", reason: "Demo target is an intentionally empty simulated-loss state." }
            : { status: "blocked", reason: "Demo target contains state belonging to another node identity." };
    }
    async waitForRecoveryStable(_expected, _options) {
        await new Promise((resolve) => setTimeout(resolve, 60));
        return this.inspect();
    }
    applyFaultScenario(scenario) {
        switch (scenario) {
            case "state-loss":
                this.state = {
                    ...clone(INITIAL),
                    nodeId: "LOST",
                    channels: [],
                    payments: [],
                    invoices: []
                };
                return;
            case "stale-state":
                this.state = clone(INITIAL);
                this.state.channels[0] = { ...this.state.channels[0], state: "CHANNEL_SHUTTING_DOWN", localBalance: "430 CKB" };
                this.state.payments.push({ id: "pay-newer", status: "SUCCESS", amount: "2 CKB" });
                return;
            case "foreign-node":
                this.state = clone(INITIAL);
                this.state.nodeId = "03fc-foreign-live-node";
                return;
            case "network-mismatch":
                this.state = clone(INITIAL);
                this.state.networkIdentity = "ckb-testnet-another-genesis";
                return;
        }
    }
    simulateBrowserStateLoss() {
        this.applyFaultScenario("state-loss");
    }
    reset() {
        this.state = clone(INITIAL);
    }
}
