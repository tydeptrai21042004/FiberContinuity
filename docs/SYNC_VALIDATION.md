> **Historical record of an earlier version.** Current status: [acceptance](RELEASE_ACCEPTANCE.md).

# Week 1 and Week 2 validation

The final v1.4.0 local run completed on 20 December 2026. Its source fingerprint is recorded in [verification-node24.json](week2-v140-evidence/verification-node24.json). This report summarizes that checkout, not a GitHub-hosted or Vercel production run.

| Suite | Cases passed | Scope |
| --- | ---: | --- |
| Vitest and TypeScript | 122/122 | Core, adapter, recovery and compatibility regressions |
| Hosted API and artifact verifier | 22/22 | API/evidence logic, not hosted deployment |
| Week 1 offline regressions | 24/24 | Runtime/configuration, observation validation and fingerprint |
| Sync protocol and HTTP | 28/28 | Crypto, capability, synthetic relay |
| Independent SDK consumer | 3/3 | Simulation/read-only boundary |
| Week 2 regressions | 17/17 | Bookmark crypto, request validation, backoff and quotas |
| Real local Redis Lua | 1/1 | Atomic capability, quota, TTL and revoke assertions |
| **Distinct automated cases** | **217/217** | Repeated runs excluded |
| Production wallet browser | 11/11 | Actual React bundle, fixture RPC, four viewport sizes |
| Existing sync browser | 10/10 | Three isolated browser contexts |
| Week 2 browser | 12/12 | QR, reload, password, expiry, quotas and revocation |
| Fiber package bootstrap | 1/1 | Actual WASM package, no node start |
| **Browser checkpoints** | **34/34** | Not tests on physical devices |

All 12 required command steps passed in the final local runner. Node 24.24.0 ran the combined suite; Node 22.24.0 also passed the new 17 regressions and local Redis integration. Local Redis 6.2.14 was used (the revised CI job specifies 7.4). Chromium used an alternate compatible local executable; standard CI uses Playwright Chromium. An earlier local run lost its temporary Redis daemon; the final run retained the service and passed.

## Evidence

- [Final local command log](week2-v140-evidence/verification-node24.log)
- [Node 22 regression log](week2-v140-evidence/regression-node22.log)
- [Node 22 Redis log](week2-v140-evidence/redis-node22.log)
- [Week 1 v1.3.1 historical run](week1-v131-evidence/verification-node24.json)
- [Week 1 real Testnet attempt](week1-v131-evidence/real-testnet-attempt.json): incomplete at RPC preflight, before node start.

The older [Week 1 v1.3.0 report](WEEK1_VERIFICATION.md) and its evidence remain historical. The final v1.4.0 runner did not execute a fresh live Testnet recovery; package bootstrap was successful. Live Upstash, actual physical devices, Vercel deployment and hosted GitHub artifacts remain outstanding. See [verification commands](HOW_TO_VERIFY.md).
