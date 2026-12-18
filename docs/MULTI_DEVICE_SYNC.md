# Wallet continuity preview: deployment and testing

## Scope
The default dashboard is now a user-facing wallet view, not a recovery lab. It watches a public full-format CKB Testnet address through a fixed, chain-verified RPC, and can display a separately observed Fiber WASM node's identifier, running status and available record counts. The public CKB address is NOT proven to belong to the observed Fiber node. Neither source grants signing rights. The original recovery lab, synthetic recovery and SDK remain unchanged in scope; the application runtime is now pinned to Fiber JS 0.10.1; see [Week 1 verification](WEEK1_VERIFICATION.md). Do not use mainnet keys or funded channels.

## Deploy
1. Merge the changed files into the project and push to GitHub; use the existing Vercel project, Node 22+, Vite framework and build command `npm run build`.
2. Create an Upstash Redis database (choose a region and plan according to your usage). In Vercel Project Settings → Environment Variables set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to the server REST credentials. Never use a `VITE_` prefix. Redeploy. The app has no new npm dependencies. Existing optional evidence configuration stays unchanged.
3. Open the HTTPS deployment. Without Redis configured, public wallet observation and existing recovery tools still work when their dependencies are available, but link creation fails explicitly. There is no production in-memory fallback. For local full-stack development use the Vercel development environment with those server credentials; the plain Vite dev server alone does not run the Vercel API routes.
4. Set appropriate Vercel firewall/rate limits for public `/api/sync` and `/api/wallet-observe` routes before sharing widely. The relay already limits session creation globally and enforces a bounded payload and 30-minute lifetime; this is not comprehensive abuse protection. Every active link produces polling/Redis requests; monitor quotas and cost. Use a dedicated Redis instance/namespace and do not expose credentials in client code or logs.

## Committee walkthrough (actual deployment)
- Open the dashboard on computer. Select **Use public test address** (the preconfigured public address) or enter another valid full-format Testnet address and select Watch. Wait for a successful RPC observation; unavailable/partial results remain unknown, not zero. Capacity is live-cell capacity, not a spendable balance.
- Create a private link labelled Phone. Use Copy private link or Show link and share it through a private channel. Open it on the phone, select Connect device. The link secret is in the URL fragment; it is stripped from the address bar on load. It is a bearer capability, not a one-time QR or proof of unique device identity.
- Create a separate link for a third device. Both companions receive encrypted full wallet-view snapshots. Companion read-only mode disables recovery navigation in this UI. No node or keys are copied to companions.
- Keep the source page open. Source polls CKB every 15 seconds, publishes approximately every 4 seconds; companions poll every 2.5 seconds. Actual time depends on RPC, network, browser throttling and Redis latency. The UI marks stale/unavailable data rather than showing it as live. Background mobile tabs may suspend.
- Disconnect and reconnect a companion's network. Verify its status and latest valid snapshot. Revoke Phone on the source and verify that link stops working without revoking the third device. Links expire after 30 minutes and there are at most four per source tab. Reloading the primary loses its in-memory control credentials; its old links then stop receiving updates and expire. Previously viewed data cannot be remotely erased. Reloading a companion requires the link again.
- Optional actual Fiber observation: use the existing **Real Fiber testnet** lab to start a dedicated zero-channel, unfunded node. Generate and securely save the two testnet secrets using the existing workflow, never share them. Return to Wallet & devices. The lab stays mounted and, while the wallet is visible, polls read-only node metadata roughly every 10 seconds using its operation mutex. Observe the separate node card and share it. Explicitly stop the node in the lab when finished. This is an observation test, not recovery or proof that the CKB address belongs to the node.

## Architecture and limitations
`src/sync/protocol.ts` implements browser Web Crypto AES-256-GCM with a fresh 96-bit IV, explicit data projection, session ID and sequence authenticated as AAD. Each link gets independent random 256-bit read and write capabilities and a separate 256-bit encryption key. The encryption key and read capability are in the invitation fragment; only the read/write credentials needed for API calls are sent in request bodies. Redis stores hashes of those credentials, the latest opaque ciphertext, sequence and expiry. Atomic Lua scripts prevent sequence rollback and recreate-after-revocation races. A companion's read capability cannot write or revoke. A leaked complete invitation enables anyone to read that link until it expires or is revoked. This is not an authenticated ECDH/QR pairing protocol, device attestation or a signed publisher protocol. Holders of a shared encryption key can fabricate encrypted content; publisher write authority is enforced by the relay. Replay cursor protection is per live companion session, not durable across reload. The relay can deny service, withhold/replay data, and observe traffic metadata. The observation API receives the public CKB address explicitly; it does not receive keys or recovery data. Trust the deployed app and its dependencies; no independent security audit has been conducted.

No hot IndexedDB replication, automatic failover, dual active nodes, payments, true cross-device private-key wallet migration, or funded recovery are implemented. No new archive or wallet seed is transmitted. The same existing recovery restrictions remain. The application release is 1.3.0; installable SDK 1.1.0 is preserved, not reissued with sync APIs. Developer-facing sync protocol is in source; a separately versioned SDK release can follow validation.

## Test commands
```bash
npm install --no-audit --no-fund
npm run test:hosted-api
npm run test:sync
npx playwright install --with-deps chromium
npm run test:sync:browser
npm run check
npm run build
```
The standalone browser fixture uses the actual new wallet UI, protocol and local HTTP relay with deterministic RPC responses. It does not exercise the React integration or live Redis/Fiber runtime. The browser suite is explicitly executed in the Spark CI workflow. Run `npm run demo:sync` to try the fixture locally at http://127.0.0.1:4175 using two independent browser contexts. Production never returns fixture balance data.
