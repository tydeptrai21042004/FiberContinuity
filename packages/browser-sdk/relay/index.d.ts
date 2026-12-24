export interface RelayStore { create(...args: unknown[]): Promise<string>; read(...args: unknown[]): Promise<unknown>; publish(...args: unknown[]): Promise<unknown>; status(...args: unknown[]): Promise<unknown>; revoke(...args: unknown[]): Promise<string>; ping(): Promise<boolean> }
/** Development and single-process use only: links are lost on restart. */
export function memoryStore(now?: () => number): RelayStore;
/** Upstash Redis over HTTPS. Reads UPSTASH_REDIS_REST_* or KV_REST_API_* when no options are given. */
export function redisStore(options?: { url?: string; token?: string; fetcher?: typeof fetch }): RelayStore;
export interface RelayHandlerOptions { store: RelayStore; /** Exact browser origins that may call the relay. Defaults to the relay's own origin. */ allowedOrigins?: string[] }
export function createRelayHandler(options: RelayHandlerOptions & { /** Value used for the per-client link limit. */ clientKey?: (request: Request) => string | undefined }): (request: Request) => Promise<Response>;
export function createNodeRelay(options: RelayHandlerOptions & { /** True only behind a proxy that overwrites forwarding headers. */ trustProxy?: boolean }): (req: any, res: any) => Promise<void>;
