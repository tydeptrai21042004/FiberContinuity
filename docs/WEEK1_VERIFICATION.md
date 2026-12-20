> **Historical reference.** Historical evidence for application v1.3.0. For the current Week 1/2 result see [validation](SYNC_VALIDATION.md) and [Spark progress](SPARK_WEEK1_WEEK2.md).

# Week 1 — FiberContinuity v1.3.0

Date: 2026-12-18. Tested against the supplied FiberContinuity-main(5).zip plus this patch, using Node 24.24.0 and headless Chromium. This is first-party local evidence, not a GitHub Actions or Vercel production result.

## Changes
- Pin Fiber JS 0.10.1 and commit a genuine npm lockfile. Exact JS bundle SHA-256 verified against the published npm tarball. Includes upstream graceful stop implementation (PR #1699).
- Adapt the real Testnet host and lab to the new runtime; check physical IndexedDB schema against upstream tag v0.10.1. Block unknown versions and cross-version archives; preserve single active node, zero-channel, empty-target and persistent journal guards.
- Retain real SDK mutation block. Successful local zero-channel restoration does not prove funded-channel safety or independent consumer recovery.
- Add exact runtime identity check, package-bootstrap browser regression, local full-cycle browser test, and synchronization commands to CI. Deployment fingerprint binds root lockfile.
- Run actual wallet layout, synchronization, local testnet recovery, and both SDK consumer examples. No redesign of the existing interface.

## Observed results
| Verification | Result | Evidence |
| --- | --- | --- |
| Exact installed Fiber distribution | PASS | runtime-artifact.log |
| TypeScript + Vitest | 122/122 PASS across 22 files | unit-and-typecheck.log |
| Hosted API, evidence verification | 20/20 PASS | hosted-api.log |
| Production build | PASS | build.log |
| Sync protocol and HTTP | 28/28 PASS | sync-browser.log |
| Sync browser fixture | 10/10 PASS, three isolated browser contexts | sync-browser.log |
| Production wallet layout | Desktop + mobile viewport PASS | local-browser.json |
| Fiber package bootstrap | PASS (actual npm runtime import, config, workers, pre-start stop; no RPC) | runtime-package-browser.log |
| Real Fiber 0.10.1 Testnet full cycle | PASS, 11 positive stages + 4 negative controls | local-browser.json |
| SDK installed package | 3/3 PASS, public declarations checked | sdk-consumer.log |
| SDK examples | Both built, both simulated recovery browser tests PASS | sdk-examples.log |

See files in [week1-evidence](week1-evidence/). The full-cycle local runner used real CKB Testnet RPC, actual WASM startup, zero channels, explicit shutdown, encrypted archive authentication, complete database readback, disposable deletion, restore, and identity-preserving restart. Negative checks: wrong password, tampered ciphertext, occupied restore, interruption-journal restart. No wallet keys, raw archives, or browser profiles are included. Browser fixtures use deterministic RPC and memory relay, not live Redis or physical phones.

Initial Chromium downloads and system launcher were unavailable in this workspace; an alternate Chromium executable installed from npm was used for local browser tests. Initial real browser requests reached the RPC preflight but failed because Chromium did not trust the environment proxy CA. Retrying with that existing CA imported into an isolated temporary trust store allowed the real Testnet full cycle to pass without disabling certificate validation. Normal GitHub runners need no special proxy setup. The final JSON is local evidence, with actual source fingerprint; it is deliberately not presented as hosted CI evidence.

## Reproduce
Open a terminal in repository root (Node 22 or 24).
```bash
npm ci --no-audit --no-fund
npm run runtime:verify
npm run check
npm run test:hosted-api
npm run build
npx playwright install chromium
npm run test:sync:browser
npm run test:runtime:package-browser
npm run test:runtime:browser
npm run sdk:test
```
The local production runner starts Vite preview on loopback port 4189, requires actual reachable CKB Testnet RPC, and writes its redacted outcome under evidence/runs/. The package bootstrap test starts a Vite dev server on loopback port 4190 and does not start a Testnet node. Optional FC_CHROMIUM_EXECUTABLE specifies an existing compatible Chromium executable; optional FC_BROWSER_PROXY applies an explicit proxy to the local full-cycle runner. No TLS verification bypass is provided.

## After pushing
1. Overlay patch at repository root, commit changed files, push to your chosen branch, merge after reviewing. The zip intentionally contains no node_modules, built dist, keys, archive, or generated SDK tarball.
2. Confirm Vercel deploys the exact v1.3.0 source/lockfile. Existing server environment variables stay unchanged.
3. On GitHub Actions, manually run **FiberContinuity CI and Spark verification** on the trusted default branch after Vercel is ready. Download its redacted evidence artifact and check all jobs and the verified deployment fingerprint. Run **npm run evidence:verify** on the corresponding checkout with the genuine hosted artifact.
4. On physical desktop and phone, test the existing private-link pairing, live public observation, reconnect and revocation with production Redis. Capture real screenshots or a short demonstration.
5. Later: run saved archive import into an independent clean browser/device and separately validate an independent real SDK integration. Confirm licensing before publishing the SDK as open source.

## Acceptance boundary
Week 1 runtime compatibility and wallet refinement have strong first-party local evidence. The upgraded release is ready for production verification, not independently certified. Week 2 fixture-based sync validation is advanced, and Week 3 disposable real Testnet recovery is advanced. No funded-channel recovery, simultaneous active nodes, old-version migration, actual physical device migration, live production Redis or new public SDK release claimed. The browser build includes a large lazily imported Fiber bundle; the build warns about chunk size but succeeds. Existing SDK package remains a simulation/read-only preview. Do not mark final grant acceptance until committee review.

Upstream: https://github.com/nervosnetwork/fiber/releases/tag/v0.10.0 ; https://github.com/nervosnetwork/fiber/blob/v0.10.1/crates/fiber-wasm-db-worker/src/db.rs ; https://www.fiber.world/docs/quick-start/run-a-node/fiberjs
