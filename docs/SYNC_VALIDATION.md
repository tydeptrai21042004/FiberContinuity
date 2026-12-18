> Historical v1.2.0 validation. See [Week 1 verification](WEEK1_VERIFICATION.md) for the v1.3.0 runtime and browser results.

# Validation report — wallet continuity revision

Source baseline: FiberContinuity-main(4).zip, commit 30fdb4f1f51ea7d4c5eee13d10daa3c53086c33f. Node 22.16.0 and globally available TypeScript 5.8.3. Application release 1.2.0.

## Executed in this environment
- `npm run test:hosted-api`: 20 passed, 0 failed.
- `npm run test:sync`: 28 passed, 0 failed. Includes strict compilation of the new dependency-free TypeScript protocol and UI controller; AES-GCM roundtrip and wrong key, tampered ciphertext and sequence, replay, cross-session rejection, expiry, revocation, isolated capabilities, HTTP integration for two independent companion links, relay outage/recovery, API input rejection and mocked Redis REST contract.
- Modified App.tsx, RealFiberTestnetLab.tsx and WalletWorkspace.tsx: TypeScript transpilation syntax diagnostics passed (not a dependency-resolved typecheck).
- Browser launch attempted with installed Chromium and Python Playwright. Local navigation failed with `net::ERR_BLOCKED_BY_ADMINISTRATOR`; no visual, mobile layout or browser execution pass is claimed. Browser tests are included in the CI workflow and should run in an unrestricted environment.

The HTTP integration uses the real protocol/HTTP handler and memory store with fixtures. Production uses a separate Redis store. No live RPC, live Upstash Redis, WASM 0.9.1 integration, dependency-resolved `npm run check`, Vite build, physical device, or real restore run was executed for this revision. npm registry DNS was unavailable here. Do not report a deployment/production or full browser PASS based on these results. The Redis Lua commands are validated at the request-contract level with a mock, not executed on Redis in this environment.

## Raw Node test logs
See `SYNC_TEST_HOSTED.log` and `SYNC_TEST_PROTOCOL.log` in this directory.
