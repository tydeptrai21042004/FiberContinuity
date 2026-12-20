# Release acceptance — Week 1 and Week 2

As of 20 December 2026, v1.4.0 local implementation and automated checks are available. This is not an official committee acceptance or production-wallet certification.

| Requirement | Evidence | Status |
| --- | --- | --- |
| Wallet UI, refresh, stale-data controls | 11 browser checkpoints across 320/390/768/1280 px | Local pass |
| Exact Fiber 0.10.1 artifact and storage guard | Runtime identity, package bootstrap, existing guard regressions | Local pass |
| Encrypted link/QR and read-only roles | Week 2 crypto and browser checks | Local pass |
| Expiry, revocation, retry and reload | Week 2 regression and browser fixtures | Local pass |
| Relay Lua atomicity and authorized quotas | Real local Redis 6.2.14 integration | Local pass |
| Installable SDK preview | Independent installed consumer, 3 cases and declarations | Local pass |
| Existing GitHub Actions integration | Node 22/24 gates, mandatory Week 2 Redis/Chromium job | Workflow source configured; hosted run pending |
| Exact v1.4.0 Vercel deployment | New hosted artifact and source fingerprint | Pending |
| Physical desktop/phone and production Upstash | Real observation, pairing, reconnect, expiry, revocation | Pending |
| Fresh actual zero-channel Testnet recovery | Exact deployed runtime, isolated profile, negative controls, byte readback/restart | Pending |
| Independent real SDK recovery, public release | Verified upstream lifecycle/consumer evidence, approved license | Blocked / pending |

Maintainer checklist:
- [x] Local 12/12 command-step verification, 217 automated cases, 34 browser checkpoints.
- [ ] Push reviewed source and deploy exact checkout.
- [ ] Collect genuine hosted Week 2 and Testnet evidence.
- [ ] Conduct physical device walkthrough with live server storage.
- [ ] Request committee review.

Keep SDK real mutation disabled until independent lifecycle evidence is adequate. The historical local v1.3.0 full-cycle result is not proof for v1.4.0. Never claim funded-channel safety from a zero-channel experiment.
