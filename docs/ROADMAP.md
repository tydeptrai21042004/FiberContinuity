# Spark Program roadmap

Current application: v1.4.0. This roadmap separates implementation, local validation and committee acceptance.

| Milestone | Delivered in current source | Remaining acceptance evidence |
| --- | --- | --- |
| Week 1 — Wallet and runtime | Responsive wallet, public CKB observation, precise Fiber 0.10.1 artifact, safety gates, build and browser regression | New Vercel deployment and exact-source hosted Testnet result |
| Week 2 — Multi-device continuity | Encrypted read-only links, local QR, optional encrypted companion reconnect, rate limits, expiry, revocation, local Redis Lua tests | Physical desktop/phone, live production Upstash, new GitHub Actions artifact |
| Week 3 — Testnet recovery and migration | Experimental zero-channel lab and prior historical local full cycle | Fresh v1.4.0 disposable recovery, clean independent browser/profile target, controlled handover feasibility |
| Week 4 — SDK and final demonstration | Installable SDK preview, typed APIs, simulation consumer, examples and guides | Independent real-runtime consumer validation if feasible, owner-approved license, final release and committee review |

No funded-channel recovery, mainnet operation, cross-version migration, simultaneous node signing or automatic primary failover is promised by the current release. If upstream lifecycle and storage guarantees are insufficient, retain the fail-closed gate and document the limitation. See [acceptance checklist](RELEASE_ACCEPTANCE.md).
