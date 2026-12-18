# Release acceptance — Spark committee

Use this checklist for review. A preview release is not the final real-runtime deliverable.

| Requirement | Evidence | Current status |
| --- | --- | --- |
| Installable SDK and typed public API | `npm run sdk:test`, package artifact | Local package tests passed |
| Independent developer examples | TypeScript and React builds; `npm run sdk:test:browser` | Local builds and synthetic Chromium examples passed; CI/deployment rerun pending |
| Technical integration guide and pitfalls | `docs/INTEGRATION_GUIDE.md`, `docs/TECHNICAL_PITFALLS.md`, `docs/QUICKSTART.md` | Present; maintainer review pending |
| Compatible Fiber runtime | Exact upstream revision, JS/WASM hashes, dependency lock, schema tests, documented writer-quiescence guarantee | Exact artifact, source schema and local disposable real Testnet full cycle passed; hosted rerun and independent lifecycle acceptance pending |
| Real zero-channel cold backup and restoration | Separate consumer app, independently isolated profiles, verified shutdown, byte readback, restarted public node identity | Not established; SDK blocks real writes |
| Real negative-path tests | Wrong password, tampering, occupied target, incompatible runtime/network, concurrent writer, interrupted restore and unknown observations | Four real disposable-browser negative controls passed; additional independent cases pending |
| Open-source release | Owner-approved license, versioned release, clean checkout instructions | License confirmation pending |

Before enabling a real recovery adapter, require the upstream shutdown fix in
the exact tested browser artifact, review its database contract, establish
exclusive access and a verified storage lifecycle, and run real acceptance
tests in a disposable zero-channel environment. Preserve negative and
inconclusive outcomes. Never use production wallets or funded channels.
A hosted lab result alone cannot substitute for a real SDK consumer test.

CI publishes only the package and allowlisted redacted evidence. Do not upload
archives, browser profiles, credentials or raw databases. External developer
feedback and committee approval are distinct from test results.
