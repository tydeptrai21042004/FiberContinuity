# Wallet and multi-device continuity

Application v1.4.0. Testnet, read-only. See [security](SECURITY.md) for the trust model.

## Setup

Deploy the application according to [Vercel deployment](VERCEL_DEPLOY.md). Wallet observation and synchronization use different APIs. Synchronization requires server-side Upstash Redis credentials, but the deterministic local fixture does not. Never place server credentials in `VITE_*` variables.

## Share a wallet view

1. On the source device, open **Wallet & devices**. Select **Use public test address**, or enter a valid lowercase full-format CKB Testnet address and select **Watch**. A complete observation displays live-cell capacity, not a spendable balance.
2. Enter a label such as Phone and select **Create link**. Copy the private link or select **Show QR**. Scan privately with the intended device; the QR is generated locally.
3. On the companion, open the link or paste it in the invitation field. Select **Connect device**. The application removes the URL fragment immediately; use the same wallet deployment on both devices.
4. Keep the source page open. The companion view is read-only; node activation and recovery navigation are disabled.
5. Repeat with a separate labelled link for each companion (at most four per source tab).

A separately observed Fiber node may appear in the metadata card. Its identity is not proved to belong to the watched CKB address. Do not start real nodes with funded channels for this walkthrough.

## Reconnection and local bookmark

- On network interruption, the companion hides stale data and retries with bounded backoff. **Retry connection now** is available unless the HTTP 429 cooldown is active.
- Optional: expand **Remember this companion on this browser**, enter a unique local passphrase of 12–128 characters and select **Save encrypted link**. After reload, enter that passphrase and select **Unlock saved link**. The bookmark contains an encrypted read invitation, not the writer token or wallet keys.
- **Forget saved link** removes the bookmark; **Disconnect** also clears the local observation and bookmark. To stop future reads on every recipient, revoke the link on the source.
- The source keeps its writer credentials in memory. Reloading the source requires creating new links; encrypted companion storage is not primary failover.

## Expiry and revocation

Each link expires 30 minutes after creation; publishing cannot renew it. The source may revoke one link or all links. A failed bulk revoke preserves links that need retry. Previously viewed data cannot be erased remotely. A leaked bearer link permits read access until expiry/revocation, so never share it publicly.

## Polling and relay limits

| Operation | Behavior |
| --- | --- |
| Public observation | Roughly every 15 seconds; manual refresh available |
| Source publish | Roughly every 4 seconds per link; independent concurrent requests |
| Companion poll | 2.5 seconds visible, 10 seconds hidden |
| Failed requests | Bounded exponential backoff up to 30 seconds |
| HTTP 429 | 60-second cooldown |
| Authorized quota | 60 reads and 60 publishes per link per minute |
| Create quota | 120 requests/minute globally |

Timing depends on the browser, RPC, network and storage latency; background tabs may suspend. Rate controls are not comprehensive denial-of-service protection. Monitor provider usage and quotas.

## Reviewer reproduction

```bash
npm ci --no-audit --no-fund
npm run demo:sync
npm run test:week2
npm run test:week2:browser
# With a disposable local Redis service:
npm run test:week2:redis
```

Install Chromium first with `npx playwright install chromium`. Local fixture output is synthetic and never returned by production. Real Redis tests execute the production Lua commands through a local test bridge; they do not connect to live Upstash. For production acceptance, repeat the pairing, live observation, outage, reconnect, individual/bulk revocation and expiry workflow on actual desktop/phone devices and record only redacted evidence.
