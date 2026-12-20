# FiberContinuity

A browser-first, Testnet-only wallet continuity and recovery reference for Fiber applications.

**Application v1.4.0 | Fiber JS 0.10.1 | SDK 1.1.0 integration preview**

FiberContinuity lets a user follow a public CKB Testnet wallet view from multiple devices without copying signing secrets. It also provides an isolated experimental Fiber node lab, local encrypted recovery archives, safety preflight and verification tools, and an installable SDK for developer integration.

The default wallet is read-only. A companion does not receive a wallet private key, database archive, channel state or permission to sign. A public CKB address is not proof of control of the separately observed Fiber node. Funded-channel recovery, mainnet use, cross-version archive migration and simultaneous active nodes are outside this release.

## Quick start

Use Node.js 22 or 24 and install the committed dependency lockfile:

```bash
npm ci --no-audit --no-fund
npm run dev
```

Open the local Vite URL. For a self-contained wallet and relay fixture (synthetic CKB observations, no live Redis):

```bash
npm run demo:sync
```

For actual public wallet observations and remote device sharing, use the HTTPS deployment with the Vercel server functions and dedicated Upstash Redis credentials. See [deployment](docs/VERCEL_DEPLOY.md).

## Week 1 — Wallet and runtime

- Responsive wallet observation, manual refresh and fail-closed stale-data handling.
- Pinned Fiber JS 0.10.1, package identity verification and strict lockfile installation.
- Experimental zero-channel Testnet lab and unchanged recovery safety gates.
- Deployment/source fingerprint and strict evidence verifier.

## Week 2 — Multi-device continuity

- Independent private links and locally rendered QR codes; maximum four links per source tab.
- Optional locally encrypted companion invitation; explicit passphrase unlock after reload.
- Fixed 30-minute expiry, individual/bulk revocation and expired-link cleanup.
- Concurrent independent publishing, adaptive polling and bounded retries.
- Authorized per-link read/publish rate limiting and real local Redis Lua integration tests.

The source must stay open to publish new observations. Reloading the primary loses its in-memory writer credentials; it must create new links. Revocation prevents new reads but cannot erase data already seen by recipients.

## Verification

```bash
npm run verify:week2
npx playwright install chromium
npm run verify:week2 -- --browser
# With a disposable Redis service on 127.0.0.1:6379 (or FC_REDIS_PORT):
npm run verify:week2 -- --browser --redis
```

The final local v1.4.0 run passed 12/12 command steps, comprising 217 distinct automated cases and 34 browser checkpoints. Tests use synthetic wallet fixtures, a real local Redis service and the actual pinned Fiber WASM bootstrap. They do not attest to live Upstash, actual mobile hardware, or a fresh hosted full-cycle Testnet recovery. See [validation](docs/SYNC_VALIDATION.md).

The existing **FiberContinuity CI and Spark verification** workflow checks Node 22/24, SDK consumer examples, Chromium, Redis Lua and the trusted default branch disposable Testnet recovery. It retains redacted verification reports. A successful local run does not substitute for evidence tied to the deployed commit.

## Documentation

| Audience | Start here |
| --- | --- |
| User | [Wallet and multi-device setup](docs/MULTI_DEVICE_SYNC.md) |
| Maintainer | [Vercel deployment](docs/VERCEL_DEPLOY.md), [verification commands](docs/HOW_TO_VERIFY.md) |
| Reviewer / Spark committee | [Week 1 and Week 2 report](docs/SPARK_WEEK1_WEEK2.md), [Word report](docs/FiberContinuity_Week1_Week2_Report.docx), [acceptance checklist](docs/RELEASE_ACCEPTANCE.md) |
| Developer | [SDK quickstart](docs/QUICKSTART.md), [integration guide](docs/INTEGRATION_GUIDE.md), [public API](docs/API_REFERENCE.md) |
| Architecture and security | [Architecture](docs/ARCHITECTURE.md), [security model](docs/SECURITY.md), [compatibility](docs/COMPATIBILITY.md) |
| Planning | [Roadmap](docs/ROADMAP.md), [changelog](CHANGELOG.md) |

Version-specific detail: [Week 1 v1.3.1](docs/WEEK1_V131.md) and [Week 2 v1.4.0](docs/WEEK2_V140.md). Older release notes, proposal drafts, patch manifests and evidence are retained as historical records; they do not establish acceptance of the current deployment.
