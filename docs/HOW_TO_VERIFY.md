# Verification guide (v1.6.0)

## Everything, locally

```bash
npm ci
npx playwright install chromium
# with a disposable Redis on 127.0.0.1:6379 (or FC_REDIS_PORT)
npm run verify:all
```

This writes `evidence/runs/verify-all.json`. Never point it at a production Redis.

| Command | Proves |
| --- | --- |
| `npm run test:reliability` | 16 real-world conditions: wrong clocks, reload, background tab, outage, network switch |
| `npm run test:migration` | 10 moves of a real Fiber node between two browsers, with bad inputs and interruptions |
| `npm run test:production-stack` | The production bundle, real API functions, real Redis and the headers from `vercel.json` work together |
| `npm run test:chaos` | 60 sessions over a network that drops, delays and duplicates requests never go back to old data and always catch up |
| `npm run test:ui` | What people see at each step on a phone and a laptop, text contrast, and layout from 320 to 1440 px |
| `npm run test:quickstart` | The quickstart works exactly as written in an empty folder |
| `npm run check:live-relay` | Pairing works on the deployed site |

## Hosted verification

1. Deploy the exact GitHub checkout to Vercel; confirm app version.
2. Run **FiberContinuity CI and Spark verification**. Both Node matrices, SDK/Chromium and Week 2 Redis/Chromium jobs must pass. Hosted disposable full-cycle checks run on the trusted default branch.
3. Download the matching redacted artifacts from that run. Confirm commit/run attempt and deployment fingerprint. Place the genuine hosted browser artifact at the documented evidence path and run `npm run evidence:verify` against the exact checkout.
4. Separately run the actual desktop/phone steps in [multi-device setup](MULTI_DEVICE_SYNC.md) on production and retain redacted results.

A local Redis result is not an Upstash result. A fixture browser checkpoint is not a physical-device observation.

## Recovery checks

The default demo and SDK simulate recovery; the opt-in real browser runner is restricted to a fresh unfunded zero-channel Testnet profile:
```bash
npm run build
npm run test:runtime:browser
```

Requires a reachable CKB Testnet RPC. Never use a funded wallet or production node. Verify credentials remain local and negative controls reject wrong password, ciphertext or authenticated-header tampering, occupied targets, and interrupted recovery. Unknown visibility must not be treated as zero or a successful check. Record an incomplete verdict for unreachable RPC or interrupted runs. Do not reuse earlier evidence for a new deployment.

## Evidence hygiene

Never upload private keys, passphrases, QR invitations, raw archives, database dumps, browser profiles or raw sensitive RPC output. Preserve redacted outcome JSON and allowlisted diagnostics only. See [acceptance checklist](RELEASE_ACCEPTANCE.md).
