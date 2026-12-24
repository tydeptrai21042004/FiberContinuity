> **Historical record of an earlier version.** Current status: [acceptance](RELEASE_ACCEPTANCE.md).

# FiberContinuity — Week 1 and Week 2 progress

20 December 2026. Application v1.4.0, Fiber JS 0.10.1, browser SDK 1.1.0 (private integration preview).

The first two milestones are implemented and locally verified. The changes improve the user-facing wallet and secure read-only multi-device observation while retaining the existing experimental Testnet recovery boundary. New hosted and physical-device evidence remains necessary before requesting formal milestone acceptance.

## Week 1: Wallet refinement and runtime compatibility

- Responsive public CKB Testnet observation, manual refresh, clear unavailable/stale capacity, node metadata freshness and keyboard controls.
- Exact runtime package verification, strict lockfile, source fingerprint including hosting/build configuration and hosted artifact provenance checks.
- Actual Fiber package bootstrap and existing isolated zero-channel lab safeguards, with no real SDK mutation.
- Reproducible local regression, build and browser gates.

## Week 2: Secure pairing and reliable multi-device continuity

- Independent private links and locally generated QR invitations; origin checking and URL fragment removal.
- Optional AES-GCM-encrypted companion invitation protected by a local passphrase; explicit unlock after page reload without copying signing material.
- Parallel per-link publication, adaptive polling, bounded reconnect backoff, individual/bulk revocation and fixed expiry cleanup.
- Per-session authorized read/publish quotas and real local Redis Lua integration testing.
- Node 22/24 CI regressions and a required Week 2 Redis/Chromium job in the existing hosted workflow.

## Demonstrated results

| Verification | Result |
| --- | ---: |
| Aggregate local command steps | 12/12 |
| Distinct automated cases | 217/217 |
| Browser checkpoints | 34/34 |
| Additional Week 2 logic and Redis cases | 18/18 |
| Four viewport sizes | 320, 390, 768, 1280 px |
| Real local Redis Lua | Pass (Redis 6.2.14; CI service 7.4 pending) |
| Fiber WASM actual package bootstrap | Pass (no real node start) |

The full result is documented in [validation](SYNC_VALIDATION.md), with redacted [local evidence](week2-v140-evidence/verification-node24.json). The browser runs used isolated synthetic wallet fixtures; the Redis service is local, not live Upstash.

## Next steps

1. Deploy exact v1.4.0 sources and run the existing GitHub Actions verification; retain Week 2 and hosted Testnet artifacts.
2. Test actual desktop and phone with production Upstash, including network interruption, reconnect, revocation and expiry.
3. Record fresh disposable zero-channel Testnet recovery and negative controls before pursuing controlled cross-profile transfer in Week 3.
4. Continue SDK documentation and independent integration validation for Week 4. Confirm licensing before public release.

The primary must stay open for new observations; reload requires new writer links. Companion invitations expire after 30 minutes, remain bearer credentials, and do not grant signing rights. Mainnet, funded-channel recovery, hot database replication and simultaneous active node operation are not supported. The project does not claim committee acceptance or a security certification.

See [release acceptance](RELEASE_ACCEPTANCE.md) for the explicit checklist and [roadmap](ROADMAP.md) for future phases.
