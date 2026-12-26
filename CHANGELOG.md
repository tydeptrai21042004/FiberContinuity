## v1.6.0 (unreleased)

**Interface**
- Opening a pairing link shows one question, "Connect this device?". Before, a phone showed the normal start page.
- A connected device shows only what it can use, instead of a page of disabled controls.
- Results and errors appear on screen for a few seconds. Before, they were at the bottom of the page.
- Balances use thousands separators; the exact fraction stays visible.
- A returning user finds the unlock field at the top.

**New**
- Device pairing works on Vercel without Redis: the built-in Runtime Cache is used when no Redis is set.
- A storage outage no longer looks like a revoked link: devices wait and reconnect instead of disconnecting.
- Revoking a link no longer reports an error when the cache needs a moment to forget it.
- Less storage use: links nobody is viewing update every 12 seconds, and page visits share one health check.
- Each link shows "Not opened yet", "Viewing now" or "Last viewed". SDK: `lastSeenAt`.
- Recent balance changes on every device.
- Share button on devices that have a system share sheet.
- A notice when device pairing is unavailable, before someone tries it.
- `npm run test:ui` checks these journeys, text contrast and layout.

## v1.5.1 (unreleased)

- Fixed: the live pairing check compared field order and would have failed on a healthy site.
- One lost request no longer hides the balance; retries wait at most 15 seconds instead of 30.
- The public balance endpoint shares identical lookups and limits each network address.
- After a move, the old browser can be told to refuse the node (`retire()`).
- Self-hosted relays answer cross-origin preflight requests for listed sites.
- New tests: production-like stack, and random network faults.
- Test runner updated; `npm audit` reports no known vulnerabilities.

## v1.5.0, SDK 1.2.0 (unreleased)

**Fixed**
- Pairing failed or looked stale when device clocks differed. All devices now use the relay's time.
- One caller could block link creation for everyone. Creation is now limited per network address.
- Reloading the source left links that nobody could revoke. They can be protected with a passphrase; otherwise they are revoked on close.
- A hidden source tab fell to about one update a minute. Updates now run from a worker, and companions see "Source in background".
- After a network switch, requests could hang for up to 9 seconds.
- A node restore interrupted after the empty database was created could never be completed.
- A wrong node key was only noticed after data had been written.
- Long balances broke across two lines.

**Added**
- `/api/health`, clear relay error codes, support for `KV_REST_API_*` variables, and a live pairing check every 6 hours.
- A balance change is published at once.
- Two-browser node migration test with bad inputs and three interruption points.
- SDK: `/sync`, `/relay`, `/fiber-testnet`, `CompanionView`. Quickstart that is tested as written. MIT license.

**Changed**
- Old patch notes and manifests moved to `docs/history`.

## v1.4.0 — Week 2 multi-device reliability (2026-12-20)

- Local private QR pairing, same-origin validation and immediate hash scrubbing, including same-tab navigation.
- Opt-in AES-GCM/PBKDF2 encrypted read-only invitation, local passphrase unlock on reload; no automatic activation.
- Parallel per-link publishing, exponential retry delays, slower hidden-tab polling, 429 cooldown, immediate reconnect on online event, fixed expiry cleanup and bulk revocation.
- Per-session authorized read/publish quotas; malformed/unexpected request fields rejected and UTF-8 byte limits enforced.
- Existing Actions expanded with Node 22/24 Week 2 tests and a mandatory real local Redis Lua / Chromium fixture job with redacted report.
- Fiber 0.10.1, 30-minute TTL, four-link limit and existing zero-channel recovery boundary retained.

## v1.3.1 — Week 1 reliability (2026-12-20)

- Add manual public-wallet refresh, fail-closed capacity timestamps and stale node metrics, responsive compact controls and keyboard pairing entry.
- Reject out-of-range indexer capacities and cycling pagination cursors.
- Bind deployment fingerprint to hosting and TypeScript build configuration and validate the expected CI attempt and origin.
- Require root lockfile installs in CI; add offline, production wallet browser, and runtime regression gates.
- Preserve the Fiber 0.10.1 pin and the zero-channel experimental recovery and SDK mutation restrictions.
- Rebuild and test the existing private SDK preview against current source; no public SDK release or license change.

## v1.0.0 — Hosted testnet monitoring and safe browser smoke

See [RELEASE_NOTES_V10.md](docs/history/RELEASE_NOTES_V10.md). Adds public-address watch-only monitor, protected daily Vercel Cron, secret-protected redacted evidence logs, and GitHub-hosted Chromium test automation. The hosted full-cycle test deletes only its newly-created zero-channel disposable profile; it never handles funded channels or existing user storage.

## v0.9.0 — Testnet readiness, atomic deletion guard and evidence

- Real RPC chain verification, browser storage readiness, safer archived-profile deletion, interrupted absent-target retry, stronger validation and SHA-256 evidence exports.
- Review scope remains zero-channel testnet; no funded-channel recovery assurances.

## v0.6.0 — 2026-10-10

- Added cold whole-database IndexedDB export/restore with strict schema, value encoding, size bounds, checksum and post-write readback.
- Added `ColdFiberHost` stop/fence/lease/persisted-identity integration contract; the public app does not invent unavailable upstream APIs.
- Added an app-owned IndexedDB lab that exercises genuine browser storage without touching a Fiber node.
- Added offline target assessment/recheck; blocked existing database overwrites; introduced quarantined, no-rollback behavior for cold restores.
- Never report authoritative peer/channel safety from matching local snapshots alone.
- Added recovery-policy regression tests and explicit validation/limitations documentation.

## v0.5.0 safety follow-up patch (2026-10-08)

- Verify adapter identity and exact Fiber runtime version after restore; block cross-adapter source/target preflight.
- Require browser Web Locks for live browser operations and a validated native lease for live write/checkpoint operations.
- Accept trusted host payment/invoice enumeration only with explicit complete coverage and strict validation; preserve unavailable coverage otherwise.
- Fix comparison badges, false saved-file success, password lifecycle and evidence state semantics; add regression tests.
- Production live/native Fiber support remains unimplemented and must not be inferred from a HEALTHY demo report.

## v0.5.0 — fail-closed recovery hardening (2026-10-08)

- Add transaction journal, resource-level operation locks, cross-tab Web Locks when available.
- Enforce rollback checkpoint; require atomic native checkpoint, storage lease and peer reconciliation for non-demo adapters.
- Quarantine incomplete or unsafe restore; verify explicitly supported automatic rollback against prior target checkpoint.
- Reject unknown network, malformed Fiber RPC responses and inconsistent snapshot coverage claims.
- Redact default evidence export, prevent reentrant UI operations, improve browser download handling.
- Add regression/fault-injection tests and Node 24 CI workflow. Demo-only UI remains intentional; production-native Fiber hooks are NOT included.

# Changelog

## 0.4.0 — Production-oriented recovery UI

- Reorganized the frontend into separate Overview, Create backup, Recover, Evidence, and isolated Demo lab workflows instead of mixing marketing, demo controls, and destructive recovery on one page.
- Added a production-style recovery wizard: archive integrity → archive authentication → target preflight → explicit destructive confirmation → restore → verification.
- Restore is now UI-locked until an authenticated archive has an explicit SAFE preflight decision.
- Added source ↔ target comparison, truthful archive status semantics, saved-backup state, local drag/drop archive import, and progressive disclosure for cryptographic metadata.
- Removed the default demo password from operational flows; it is filled only inside Demo lab.
- Added native `<dialog>` confirmation before mutation and a recovery progress timeline driven by real continuity-engine stage callbacks.
- Added typed operation banners with accessible live-region/error semantics, larger typography/targets, reduced-motion handling, and stronger small-screen layouts.
- Version display now comes directly from `package.json`, eliminating UI/package version drift.
- Added a regression test for restore-stage telemetry ordering.

## 0.3.1 — Fail-closed recovery hardening

- Fixed generic target safety so an empty same-identity target with unavailable recovery visibility requires explicit review instead of being inferred safe.
- Made rollback checkpoint capture fail closed on operational errors; only explicit unsupported capability may proceed without rollback.
- Extended automatic rollback handling through restart and stabilization failures.
- Made full-coverage payment/invoice verification mismatches hard failures.
- Removed synthetic safety-critical IDs from `FiberJsAdapter`; missing/duplicate node/channel identity data now fails inspection.
- Updated `FiberJsAdapter` to parse Fiber 0.9.x nested channel `state_name` plus local/remote balances, dynamically reporting full vs metadata channel coverage.
- Replaced prefix-based prerelease matching with semantic-version parsing so rc10/rc11 are not confused with rc1.
- Hardened archive validation for nested shapes, canonical base64, cryptographic parameter lengths, record schemas, duplicate IDs, bounded record counts, and browser memory limits.
- Added regression tests for fail-closed target visibility, rollback export failures, stabilization rollback, strict archive parsing, semantic-version edge cases, and FiberJsAdapter identity handling.
- Added Node 24 repository pins, GitHub CI, `.gitignore`, `.env.example`, and evidence-run placeholder files to match documented repository structure.
- Aligned current-version wording across README, roadmap, security, and validation documentation.

## 0.3.0 — Reviewer-ready recovery console

- Reworked the demo UI into an operational recovery dashboard with workflow state, security guarantees, richer session inspection, archive metadata, evidence export, and responsive layout.
- Added a guided one-click backup → loss → preflight → restore → verify demonstration.
- Added a deterministic safety scenario lab for browser state loss, stale same-identity state, foreign live nodes, and network mismatch.
- Added machine-readable reviewer evidence bundles without passwords or decrypted native backup bytes.
- Archive import now performs corruption validation before accepting the file and rejects oversized files before reading them into memory.
- Added a pre-mutation target race guard to close the check-then-use window after preflight.
- Added core password-policy enforcement and validation of recovery stabilization settings.
- Hardened demo native-backup parsing and expanded recovery edge-case regression tests.

## 0.2.2 — Node 24 / Vercel runtime alignment

- Moved Vercel/CI/local runtime pins to Node.js 24.

## v1.0.1 — cumulative deployment repair
- Ship the missing v0.9 readiness/evidence helpers and host changes in a cumulative patch suitable for partial-upgrade repositories.
- Hosted Chromium preflights the deployed application version and controls, distinguishing stale deployment from a genuine Fiber test failure.
- Browser runner records bounded failure-stage codes; Vercel evidence ingestion only logs allowlisted values.
- Missing optional Vercel evidence token no longer turns successful browser evidence into a failed run; GitHub evidence artifact is always saved.
- Hosted workflow checks tests/build before visiting the deployed application when the updated workflow can be committed.
