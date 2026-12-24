/**
 * One shared time base for all paired devices.
 *
 * Phones and laptops are often tens of seconds apart. Comparing "observed at" from one
 * device with the clock of another made fresh data look stale and valid links look
 * expired. Each device therefore measures its offset to the relay and works in relay time.
 *
 * Limit: the relay is trusted for time, as it already is for availability. It still cannot
 * read or forge a snapshot, and sequence numbers must increase within a session.
 */
export declare class RelayClock {
    private readonly local;
    private offset;
    private known;
    private error;
    constructor(local?: () => number);
    now(): number;
    get synced(): boolean;
    get offsetMs(): number;
    iso(): string;
    /** `sentAt`/`receivedAt` are local times around the request; the reply is assumed to be mid-way. */
    observe(relayNow: unknown, sentAt: number, receivedAt?: number): void;
}
