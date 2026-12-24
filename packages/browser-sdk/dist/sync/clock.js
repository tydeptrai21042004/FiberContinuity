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
export class RelayClock {
    local;
    offset = 0;
    known = false;
    error = Infinity;
    constructor(local = () => Date.now()) {
        this.local = local;
    }
    now() { return this.local() + this.offset; }
    get synced() { return this.known; }
    get offsetMs() { return Math.round(this.offset); }
    iso() { return new Date(this.now()).toISOString(); }
    /** `sentAt`/`receivedAt` are local times around the request; the reply is assumed to be mid-way. */
    observe(relayNow, sentAt, receivedAt = this.local()) {
        if (typeof relayNow !== 'number' || !Number.isSafeInteger(relayNow) || relayNow < 1_600_000_000_000 || relayNow > 4_102_444_800_000)
            return;
        // A clock change or suspend during the request makes the measurement useless.
        if (receivedAt < sentAt || receivedAt - sentAt > 10_000)
            return;
        const measured = relayNow - (sentAt + receivedAt) / 2;
        // The relay may have answered at any moment during the request, so half its duration is the error bound.
        const error = (receivedAt - sentAt) / 2 + 50;
        // Keep the most precise reading. Replace it only by a better one, or when both cannot be
        // true, which means that this device's clock was changed.
        if (this.known && error >= this.error && Math.abs(measured - this.offset) <= error + this.error)
            return;
        this.offset = measured;
        this.error = error;
        this.known = true;
    }
}
