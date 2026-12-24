/**
 * Preserve the pinned upstream config's 0x-prefixed script hashes, type IDs,
 * out-points and index values. The default YAML core schema coerces these into
 * JavaScript numbers (including lossy 256-bit values), which makes WASM node
 * initialization fail even though the browser and CKB RPC preflight pass.
 *
 * Fiber's own getDefaultConfig() and upstream browser example use failsafe.
 * This config never inherits native TCP bootnodes or advertises a listener.
 */
export declare function browserFiberTestnetConfig(upstreamConfig: string): string;
