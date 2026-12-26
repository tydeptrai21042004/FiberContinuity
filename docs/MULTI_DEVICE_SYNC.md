# Follow a wallet on several devices (v1.6.0)

Testnet, read-only. No wallet key, database or signing right leaves the source device. See the [security model](SECURITY.md).

## Share

1. On the source, open **Wallet & devices** and watch a CKB Testnet address.
2. Enter a label and select **Create link**. Use **Show QR** or copy the link privately. One link per device, four at most.
3. On the other device, open the link and select **Connect device**.

A link works for 30 minutes and can be revoked at any time. Anyone who has the complete link can read the view. Revoking stops new reads; it cannot erase what was already seen.

Each link shows **Not opened yet**, **Viewing now** or **Last viewed**. This shows that *someone* used the link, not who. If a link you never sent is being viewed, revoke it.

## What the companion shows

| Shown | Meaning |
| --- | --- |
| Synced | Live |
| Source in background | The source tab is hidden. Data still arrives, sometimes only once a minute |
| Source paused in background | The phone or browser has stopped the hidden source page. Open it again |
| Source offline / stale | The source stopped sending |
| Offline / retrying | This device cannot reach the relay |

The balance is hidden whenever it is too old to trust. **Recent changes** lists up to five balance changes seen since the page was opened. It is not a transaction history and is not stored.

## Reload and reconnect

- **Source:** select **Keep my links after a page reload** and set a local passphrase. After a reload, enter it under **Restore my links**. Without this, reloading or closing the page **revokes** its links, so none are left without an owner.
- **Companion:** select **Remember this companion** and set a local passphrase.
- Protected links can be active in one tab at a time.
- After a Wi-Fi/4G change, both sides reconnect at once instead of waiting for a timeout.
- Devices use the relay's time, so a wrong clock on a phone no longer breaks pairing.

## Limits

| Operation | Behavior |
| --- | --- |
| Balance check | About every 15 seconds, or on **Refresh observation** |
| Publish | At once when the balance changes, otherwise about every 8 seconds; every 12 seconds when nobody is viewing a link |
| Companion poll | 2.5 seconds visible, 10 seconds hidden |
| Reads / publishes | 60 each per link per minute |
| Retries | One lost request is ignored; then every 5 to 15 seconds |
| Balance requests | 40 per network address per minute, per server instance |
| New links | 12 per network address per minute, 600 per minute in total |

People behind one shared address (an office or some mobile networks) share the limit of 12. This is not full protection against a distributed attack.

## Is pairing working right now?

Open `/api/health` on the site, or run `npm run check:live-relay`. Error codes are explained in [deployment](VERCEL_DEPLOY.md#when-pairing-fails).
