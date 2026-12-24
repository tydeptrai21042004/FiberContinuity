/**
 * Steady timer that keeps running while the tab is in the background.
 * Browsers slow page timers down to about one per minute for hidden tabs; timers in a
 * dedicated worker are not slowed that way. A frozen mobile tab still stops completely.
 * Falls back to a page timer when a worker cannot be created.
 */
export declare function startTicker(ms: number, tick: () => void): () => void;
