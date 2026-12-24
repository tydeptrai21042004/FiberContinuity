export declare const LINK_TTL_MS: number;
export declare const STALE_MS = 16000;
export declare const POLL_MS = 2500;
export declare const PUBLISH_MS = 4000;
/** A source tab in the background may only be able to publish about once a minute. */
export declare const BACKGROUND_STALE_MS = 75000;
export declare const HIDDEN_POLL_MS = 10000;
export declare const MAX_LINKS = 4;
export declare const MAX_RETRY_MS = 15000;
export declare const BOOKMARK_KEY = "fc.sync.encrypted-companion.v1";
export declare function retryDelay(failures: number, status?: number, base?: number): number;
export declare function expiryValid(value: unknown, now?: number): value is number;
export declare function staleLimit(source?: 'active' | 'background'): number;
export declare function freshSnapshot(observedAt: string, now?: number, limit?: number): boolean;
export declare function ownInvitation(value: string, origin: string): string;
