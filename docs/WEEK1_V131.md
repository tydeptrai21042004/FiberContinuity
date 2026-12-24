> **Historical record of an earlier version.** Current status: [acceptance](RELEASE_ACCEPTANCE.md).

> Historical v1.3.1 evidence. Current application v1.4.0 incorporates these changes; see [current validation](SYNC_VALIDATION.md).

# Week 1 — v1.3.1 maintenance and verification

Date: 2026-12-20. Base: the supplied FiberContinuity-main(7).zip (v1.3.0). This revision targets Week 1 only. No repository push or production deployment has been performed.

## Implementation

| Area | Changes |
|---|---|
| Public wallet | Explicit refresh, keyboard validation and pairing entry, stale/malformed/missing timestamp fail-closed handling. Old node counts hidden when observations are stale or the companion is disconnected. |
| Observation races | When the selected address changes during an RPC request, the outdated response is ignored and a fresh request starts for the new address. |
| Wallet API | Enforce CKB uint64 capacity field bounds, retain exact BigInt precision, reject nonconsecutive pagination cursor cycles. |
| Runtime | Keep exact Fiber JS 0.10.1 npm distribution verification, physical storage contract, shutdown/recovery safety guards and read-only SDK observer unchanged. |
| Deployment identity | Include Vercel and TypeScript app/build configuration in source fingerprint; verify expected GitHub run attempt and deployment origin. |
| CI | Root npm ci only, lockfile-sensitive caching, offline regression suite on Node 22 and 24, production wallet smoke on Chromium. |
| Evidence | One-command verification, sanitized JSON outcomes and explicit scope. Prior v1.3.0 reports are historical. |

## Commands (local)
Use a supported Node 22 or 24 release (latest patch recommended).
```bash
npm ci --no-audit --no-fund
npm run verify:week1
npx playwright install chromium
npm run verify:week1 -- --browser
```
On Linux CI, use `npx playwright install --with-deps chromium` if necessary. If a compatible Chromium executable is already installed, set FC_CHROMIUM_EXECUTABLE to its path. Do not disable TLS validation to run RPC tests.

The verification script writes `evidence/runs/week1-verification.json`; any failed required command returns a nonzero exit code. The browser flag selects additional browser checks; the default runs offline/production build and SDK validation. Browser fixtures explicitly intercept wallet observations. They are not a live CKB balance, production Redis, physical phone or independent funded-channel recovery test.

For separate real Testnet verification, only use the existing disposable zero-channel full-cycle UI/runner:
```bash
npm run build
npm run test:runtime:browser
```

## Acceptance checklist

- [x] Exact Fiber distribution validated locally.
- [x] Lockfile consistency and reproducible installation locally.
- [x] TypeScript, regression tests, production build.
- [x] Responsive wallet and read-only synchronization fixtures in isolated Chromium.
- [x] Independent installed SDK consumer verification (simulation/read-only only).
- [ ] New live CKB Testnet full-cycle evidence: attempted, blocked at CKB RPC preflight in this environment.
- [ ] New production Vercel deployment and genuine hosted Actions evidence for v1.3.1.
- [ ] Committee review and final acceptance.

The separately recorded local live attempt stopped before node start. No successful real recovery result is claimed for this revision. The v1.3.0 real Testnet result cannot be reused as a v1.3.1 hosted result because the source fingerprint has changed. No funded channels, simultaneous active-node migration, old runtime archives or real SDK mutation have been enabled.

## Deployment/review

1. Apply the updates from the patch ZIP to the supplied v1.3.0 checkout or use the complete source ZIP. Review the changes and commit them.
2. Push the intended branch and let Vercel deploy that exact source and lockfile.
3. Check the wallet header reads v1.3.1; smoke test a public Testnet observation on desktop and mobile.
4. Run **FiberContinuity CI and Spark verification** on the trusted default branch after deployment. All gates must pass. Download the matching redacted hosted artifact.
5. Verify the artifact against the exact deployed checkout using `npm run evidence:verify`. For offline verification, set the expected deployment origin/Actions run variables if available.
6. Keep Week 2 production Redis and physical device pairing validation separate. Confirm licensing before an eventual public SDK release.

## Validation sources
Current local logs and the runner's JSON are in docs/week1-v131-evidence. The real Testnet JSON has a distinct file recording its actual incomplete verdict. The root SDK release is a regenerated private preview from the supplied current source, not a newly published SDK version. The build still warns about the large lazy Fiber WASM distribution.

## Observed v1.3.1 results

| Check | Fresh result |
|---|---|
| Node 24.24.0 aggregate verification | 10/10 required command steps passed |
| TypeScript + Vitest | 122/122 across 22 files |
| Hosted API / artifact verifier | 22/22 (2 new cases) |
| Week 1 offline regression suite | 24/24 new cases |
| Sync protocol / HTTP | 28/28; repeated successfully by browser gate |
| Independent installed SDK | 3/3 plus public declaration check |
| Production wallet browser | 11 checkpoints passed: 320/390/768/1280 px, partial/stale/offline and refresh, exact fingerprint |
| Browser fixture sync | 10 checkpoints passed across 3 isolated browser contexts |
| Runtime bundle verified + Chromium bootstrap | PASS; actual package loaded, workers constructed, no node start |
| Production bundle | PASS, large lazy Fiber chunk warning |
| Node 22.24.0 compatibility rerun | TypeScript + Vitest 122/122; API 22/22; new regression 24/24 |
| Vitest-only coverage | 82.91% core line coverage; 24.68% whole source line coverage |
| Live Testnet full cycle | INCOMPLETE: CKB_RPC_CONNECTIVITY at ckb-rpc-preflight, before starting a node |

There are 199 distinct passing automated test cases in the Node 24 suites (122 + 22 + 24 + 28 + 3), and 22 browser checkpoints (11 + 10 + 1). Repeat runs are not counted as additional tests. Coverage excludes the independent Node and Playwright suites and does not imply UI/security completeness. The standard Playwright Chromium download and system launcher were unavailable; local browser verification used an alternative Chromium binary from an npm package, without changing the application dependencies or bypassing TLS verification.
