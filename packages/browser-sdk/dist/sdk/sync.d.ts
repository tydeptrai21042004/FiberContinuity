import { RelayError, validateView, type WalletView } from '../sync/protocol.js';
import { MAX_LINKS } from '../sync/reliability.js';
export { RelayError, validateView, MAX_LINKS };
export type { WalletView };
export type SyncStatus = 'connecting' | 'synced' | 'source-background' | 'source-stale' | 'offline' | 'ended';
export interface SyncOptions {
    /** Your relay endpoint. Same-origin `/api/sync` by default. */
    relayUrl?: string;
    fetcher?: typeof fetch;
}
export interface SourceOptions extends SyncOptions {
    /** Called before each publish. Return only what a companion may see; unknown fields are dropped. */
    getView(): WalletView;
    onError?(error: unknown): void;
}
export interface SyncLink {
    readonly id: string;
    readonly label: string;
    readonly expiresAt: number; /** When a companion last read this link (relay time), or null. */
    readonly lastSeenAt: number | null;
    url(base: string): string;
}
export interface SyncSource {
    createLink(label?: string): Promise<SyncLink>;
    links(): SyncLink[];
    /** Call when your data changes; otherwise a heartbeat is sent about every 4 seconds. */
    publish(): Promise<void>;
    revoke(id: string): Promise<void>;
    /** Revokes every link, then stops. */
    close(): Promise<void>;
}
export declare function createSyncSource(options: SourceOptions): SyncSource;
export interface CompanionState {
    status: SyncStatus; /** null whenever the data is too old to show. */
    view: WalletView | null;
    lastUpdate: number | null;
    expiresAt: number | null;
}
export interface CompanionOptions extends SyncOptions {
    invitation: string;
    onChange?(state: CompanionState): void;
}
export interface SyncCompanion {
    state(): CompanionState;
    subscribe(listener: (state: CompanionState) => void): () => void;
    refresh(): Promise<void>;
    close(): void;
}
export declare function createSyncCompanion(options: CompanionOptions): SyncCompanion;
