# Spark revision validation

## Executed in the editing environment (Node 22.16.0, TypeScript 5.8.3)

- SDK compilation, declaration generation and npm pack: PASS.
- Installation of the tarball into a clean temporary project using npm offline: PASS.
- Independent package tests: 3/3 PASS (multiple assertions covering positive simulated recovery, password/tampering/occupied-target rejection, concurrency, real-runtime blocking).
- External consumer declaration check: PASS.
- Existing hosted API/source fingerprint/evidence verification tests: 20/20 PASS.
- React component JavaScript syntax check: PASS.
- Standalone vanilla TypeScript source typecheck against installed tarball: exit 0.

## Not executed

Full root dependency install failed with EAI_AGAIN resolving registry.npmjs.org. Therefore no new root Vite build, Vitest run, React dependency/bundle test, browser automation, real WASM or Testnet recovery was verified. The CI workflow contains SDK and standalone example checks. No dependency lockfile was fabricated. The root Fiber JS 0.9.1 pin and original experimental real lab are preserved; all real SDK recovery is explicitly disabled. The SDK is an integration preview, not yet the committee's complete real-runtime deliverable. The repository has no explicit license file in the supplied source; package license is UNLICENSED pending owner confirmation before public release.

## Unified workflow revision — additional validation

- Exactly one workflow file remains: `.github/workflows/hosted-testnet.yml` (the old `ci.yml` is removed).
- Re-executed SDK build, npm pack, independent offline install, declaration check and consumer tests: PASS (3/3 tests).
- Re-executed hosted API/fingerprint/verifier tests: PASS (20/20 tests).
- YAML parsed; all 17 shell blocks checked with `bash -n`; new browser test script passed `node --check`.
- Added independent production-bundle Chromium tests for both examples, including transfer of an encrypted synthetic archive between fresh contexts. These were not executed because project and Playwright dependencies are unavailable locally. They are required in the unified CI workflow.
- Corrected React example import for Vite's classic JSX transform. Full example bundles still require CI verification.
- No real recovery, deployment, full application build, full Vitest suite or GitHub Actions execution claimed. The runtime and license blockers above remain.
