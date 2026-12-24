import type { RelayClock } from './clock.js';
export type WalletView = {
    observedAt: string;
    address: string;
    capacityCKB: string | null;
    balanceObservedAt: string | null;
    balanceState: 'idle' | 'fresh' | 'unavailable';
    /** Whether the source page was in the foreground when it published. Older sources omit it. */
    source?: 'active' | 'background';
    node: {
        id: string;
        capturedAt: string;
        running: boolean;
        channels: number | null;
        payments: number | null;
        invoices: number | null;
    } | null;
};
export type Envelope = {
    v: 1;
    seq: number;
    iv: string;
    data: string;
};
export type Invite = {
    id: string;
    readToken: string;
    key: string;
};
export type Primary = Invite & {
    writeToken: string;
    expiresAt: number;
    seq: number;
};
export declare function validateView(value: unknown): WalletView;
export declare function newPrimary(): Primary;
export declare function readHash(inv: Invite): Promise<string>;
export declare function invitation(inv: Invite, base: string): string;
export declare function parseInvitation(input: string): Invite;
export declare function seal(inv: Invite, seq: number, view: WalletView): Promise<Envelope>;
export declare function openEnvelope(inv: Invite, e: Envelope, accepted: number): Promise<WalletView>;
export declare class RelayError extends Error {
    status: number;
    code?: string | undefined;
    constructor(status: number, message: string, code?: string | undefined);
}
export type RelayReply = {
    expiresAt?: number;
    envelope?: Envelope | null;
    ok?: boolean;
    now?: number;
    seq?: number; /** Relay time of the last read by a companion. */
    seenAt?: number | null;
};
export type RelayOptions = {
    endpoint?: string;
    clock?: RelayClock;
    fetcher?: typeof fetch;
};
/** AbortSignal.any/timeout are missing in some still-common mobile browsers. */
export declare function deadline(ms: number, ...signals: (AbortSignal | undefined)[]): {
    signal: AbortSignal;
    done: () => void;
};
export declare function relay(action: string, id: string, token: string, more?: Record<string, unknown>, signal?: AbortSignal, { endpoint, clock, fetcher }?: RelayOptions): Promise<RelayReply>;
