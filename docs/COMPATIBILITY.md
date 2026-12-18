# Compatibility matrix (v1.3.0)

| Environment | Status |
| --- | --- |
| Node 22 / 24 | CI targets; local results see Week 1 verification |
| React 19 | Existing app and independent SDK example |
| Fiber JS 0.9.1 | Historical experimental lab; no longer the app runtime; no SDK mutation |
| Fiber JS 0.10.1 | Pinned and locally validated for the isolated zero-channel Testnet lab; artifact, storage schema and real full cycle passed; deployment revalidation required |
| Other Fiber versions | Not validated; no SDK mutation |
| Mainnet, funded channels, partial restoration, cross-version archive migration | Unsupported |

The 0.10.1 package contains the graceful stop implementation introduced by upstream PR #1699. A resolved stop is mandatory; failure retains the active lease and blocks cold access. A matching physical IndexedDB schema is not proof of logical cross-version record compatibility. The SDK continues to block real mutation until independent integration evidence establishes its lifecycle. The local/hosted disposable browser check is not a certification of funded-channel safety.

Sources: https://github.com/nervosnetwork/fiber/releases/tag/v0.10.0 ; https://github.com/nervosnetwork/fiber/tree/v0.10.1 ; https://www.fiber.world/docs/quick-start/run-a-node/fiberjs
