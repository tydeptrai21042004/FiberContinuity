> **Historical reference.** Historical proposal draft with original budget and scope. It is not the current acceptance report or an updated funding agreement. See [Week 1/2 progress](SPARK_WEEK1_WEEK2.md).

# Spark Program | FiberContinuity — Cross-Device Fiber Wallet Continuity, Backup and Recovery

## Overview and problem
Fiber applications need practical ways to follow a wallet from different devices and protect their browser-local node data. FiberContinuity proposes a user-facing Testnet wallet continuity application alongside the existing reusable browser recovery SDK. The goal is to reduce the gap between an integration example and an interface that users and reviewers can try directly.

## Proposed solution
A responsive wallet-first application supports read-only public CKB Testnet observation, separate actual Fiber WASM metadata when available, encrypted cross-device wallet-view sharing, reconnect and revocation. A primary browser publishes a minimal encrypted snapshot to independent companion links; a phone or second computer can follow updates without receiving signing secrets or starting a duplicate node. Existing local archive creation, authenticated restore preflight, and evidence tools remain available. Device transfer of actual node state is a separate experimental milestone, limited to a verified compatible runtime and dedicated zero-channel Testnet profiles.

## Existing work and current revision
The original SDK, React recovery components, standalone examples and technical documentation are preserved. The new wallet UI, read-only observation API, encrypted snapshot protocol and expiring relay have been implemented in source. Local protocol and HTTP tests have passed. Browser rendering, live relay deployment and physical cross-device testing still require verification; the implementation does not claim funded-channel recovery, simultaneous signing or an upstream durable shutdown barrier. A public CKB address observation is not proof of ownership of the Fiber node displayed separately.

## Deliverables and milestones (four weeks)
| Week | Deliverable | Budget |
|---|---|---:|
| 1 | Wallet-first UI, source observation, runtime compatibility investigation | $70 |
| 2 | Encrypted device links, live snapshot updates, expiry and revocation | $100 |
| 3 | Hosted desktop/phone testing, reconnect and recovery safety evaluation; investigate controlled zero-channel handover on verified runtime | $80 |
| 4 | Developer integration guidance, regression evidence, committee walkthrough and release notes | $50 |
| | Total | $300 |

## Acceptance and safety
The committee can open the deployed application on a computer and phone, observe the same public wallet view, create an encrypted link, connect the companion, check subsequent observations, interrupt connectivity and revoke the link. The primary and companion roles are explicit. Reviewers can also exercise the existing recovery workflow with disposable Testnet data. Any actual Fiber recovery claim is conditional on a separately verified runtime, shutdown, storage compatibility and restart evidence. The implementation will not enable simultaneous active node identities, automatic failover, signing on companions or funded-channel recovery.

## Resources
- Repository: https://github.com/tydeptrai21042004/FiberContinuity
- Deployment: https://fiber-continuity.vercel.app/ (new revision must be deployed before testing)
- Developer documentation: repository `docs/MULTI_DEVICE_SYNC.md`
- Tests: `npm run test:sync`, `npm run test:sync:browser`, existing hosted recovery checks

The funding request remains $300 over four weeks. This is a proposed Testnet MVP, not a production wallet or a guarantee of Mainnet fund safety.
