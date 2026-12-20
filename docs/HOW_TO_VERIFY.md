# Verification guide (v1.4.0)

## Local matrix

Install dependencies using Node.js 22 or 24 and the committed lockfile.

```bash
npm ci --no-audit --no-fund
npm run verify:week2
npx playwright install chromium
npm run verify:week2 -- --browser
# Optional: disposable loopback Redis service running; default port 6379
npm run verify:week2 -- --browser --redis
```

Use `FC_CHROMIUM_EXECUTABLE` for an existing compatible local Chromium and `FC_REDIS_PORT` for an alternate loopback Redis port. Do not disable TLS verification. On CI use `npx playwright install --with-deps chromium`.

The runner writes `evidence/runs/week2-verification.json` with command outcomes, exact source fingerprint, scope and verdict. It returns nonzero when a required step fails. For granular commands consult [validation](SYNC_VALIDATION.md), [Week 1](WEEK1_V131.md) and [Week 2](WEEK2_V140.md).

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
