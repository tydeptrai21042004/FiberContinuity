# Technical pitfalls for browser-based Fiber recovery

| Pitfall | Cause / detection | Mitigation / validation |
| --- | --- | --- |
| Shutdown without flush | 0.9.1 stop does not establish completed writes; stable reads do not prove commit | Review upstream PR #1699 and exact build; run instrumented worker/storage regression; keep real SDK gate closed until proven |
| Multiple writers | Tabs and workers share origin storage | Stable unique profile identity, shared Web Lock protocol and native writer fencing; race tests with two tabs |
| Wrong database | Naming/schema changes or multiple candidates | Exact database enumeration and reviewed schema contract; reject ambiguous names; existing `fiber091-storage-contract.test.ts` |
| Missing browser isolation | COOP/COEP or resource headers absent | Check `crossOriginIsolated`, SharedArrayBuffer, secure context; `browser-config.test.ts` |
| Browser networking | TCP bootnodes or CORS failure | Explicit WSS for intended peers, HTTPS CKB RPC with chain verification; isolated recovery without auto-connect; `testnet-readiness.test.ts` |
| Wrong chain or runtime | Same display name is not same genesis/config/build | Authenticate network/config and exact version; block unknown versions; `compatibility.test.ts` |
| Partial history | RPC error or pagination can look empty | Require exhaustive channel enumeration; unavailable is unknown; `fiber-js-adapter.test.ts` |
| Password/tampering | Incorrect password or modified payload | AES-GCM authentication before mutation; independent consumer tests and `archive.test.ts` |
| Occupied target | Existing records may be newer than archive | Never overwrite; preflight and revalidation under lease; `cold-preflight-nonmutating.test.ts` |
| Quota/eviction | Browser can clear origin state or run out of disk | Keep external encrypted copies, check quota; no persistence guarantee; test storage errors |
| Interrupted restore | Browser closure or blocked DB transaction | Durable journal before mutation; quarantine on failure; no blind retry or journal clearing; `cold-recovery-journal.test.ts` |
| Duplicate node identity | Original and restored instances can both connect | Stop original; restore isolated target; verify identity before any network use; manual test |
| Key handling | Node identity may rely on separately retained keys | Document exact key dependencies and recovery steps; never expose keys in public logs; test independent profile with separately retained test keys |
| Funded/stale channel state | Peer commitments may advance after backup | Outside scope; block all actual channels; never infer safety from node restart or digest equality |
| Misleading evidence | Local checks do not prove peer safety | Separate storage, restart, identity, network and safety results; mark unavailable as inconclusive |

Existing test filenames refer to repository tests, not a claim they ran in this revision. Run `npm run check` after installing dependencies and `npm run sdk:test` for independent package tests. Live browser acceptance still requires a verified runtime and new Testnet evidence.
