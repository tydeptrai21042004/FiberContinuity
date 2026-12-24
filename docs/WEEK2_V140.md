> **Historical record of an earlier version.** Current status: [acceptance](RELEASE_ACCEPTANCE.md).

# Week 2 — Reliable Multi-Device Continuity (v1.4.0)

Date: 2026-12-20. Base: FiberContinuity v1.3.1. Week 1 remains intact; no GitHub push or production deployment has been made from this workspace.

## User workflow
1. Open the source wallet, watch a valid public CKB Testnet address (or observe a dedicated Fiber Testnet node).
2. Create a separately labelled read-only link for each companion. Copy it privately or select Show QR and scan with the intended phone. Hide QR blanks its canvas.
3. The companion opens the link, verifies the site, and explicitly selects Connect device. The app removes the pairing fragment from the address bar.
4. Optionally expand Remember this companion and enter a unique local passphrase (12–128 characters), then save the encrypted invitation. After a reload, enter the same passphrase and unlock the saved link. The relay must still confirm the original expiry and return an authenticated snapshot. No password, wallet private key, archive, or write capability is stored in the bookmark.
5. The primary can revoke individual links or all links at once. A failed bulk revoke retains failed rows so it can be retried. A companion's Disconnect action clears its bookmark and local observation; it does not remotely revoke the source's link.

## Reliability and security decisions
- Preserve existing AES-GCM v1 encrypted snapshots, independent per-link keys and fixed 30-minute lifetime. QR generation is local using pinned qrcode-generator 2.0.4; no QR web service or camera permission.
- The companion bookmark uses AES-256-GCM, random 16-byte salt, random 12-byte nonce, PBKDF2-HMAC-SHA256 (600,000 iterations), and AAD binding origin and expiry. Only encrypted reader invitation is stored in localStorage. Users must unlock explicitly; no password is persisted. A weak passphrase is vulnerable to offline guessing, and malicious scripts running on the same origin or compromised devices remain outside this protection model.
- The source and reader remain in memory when active. No primary writer credential persistence across reload, no automatic failover, no indefinite pairing renewal. Recreate links when they expire or the source reloads.
- Companion polling is 2.5 seconds when visible and 10 seconds when hidden. Failure retries increase up to 30 seconds; 429 responses pause for 60 seconds. The source publishes to independent links concurrently with independent backoff. The client hides stale observations and drops same-sequence changes/rollback within an active session. Across reload, the bookmark does not persist a latest-sequence watermark; a compromised relay replaying a still-fresh older snapshot is not ruled out.
- Read/write capabilities remain separate at the relay; only authorized operations consume the corresponding per-session quota (60 reads and 60 publishes per minute). Create retains a global 120/minute quota. This controls authorized relay usage, not distributed denial of service or unauthenticated HTTP cost. Revoke is not throttled by read/publish quotas. Redis Lua commands preserve remaining TTL and do not extend it.
- Pairing links are bearer credentials—not mutually authenticated device identities. Anyone who receives a complete link can see read-only snapshots until expiry or revocation. Revocation does not remove observations a recipient has already copied.
- Runtime remains Fiber JS 0.10.1; no real SDK mutation, simultaneous node signing, payment/channel database sync or funded-channel recovery.

## Verification
```bash
npm ci --no-audit --no-fund
npm run verify:week2
npx playwright install chromium
npm run verify:week2 -- --browser
# With a disposable local Redis service running on loopback:
npm run verify:week2 -- --browser --redis
```
Optional `FC_REDIS_PORT` selects the local Redis port. The test uses a synthetic HTTP-to-Redis bridge that executes the production adapter's exact Lua commands against real Redis. It does not contact Upstash or require credentials. Use an isolated local service, never a tunnel to a production Redis database. The runner writes `evidence/runs/week2-verification.json`.

## Existing CI workflow changes
- `ci.yml` and `hosted-testnet.yml`: Node 22/24 regression matrix now includes Week 2 suite.
- `hosted-testnet.yml`: dedicated Week 2 job on Node 22 with Redis 7.4 service and Chromium, runs encrypted pairing and real local Redis integration, uploads only a redacted command-outcome report. Aggregate verification summary requires this job to pass.
- Existing SDK, Week 1, build and trusted-default-branch hosted zero-channel Testnet recovery jobs remain in place. PR fixtures do not use production secrets.

## Acceptance boundaries
- Local browser regression is an isolated desktop/mobile viewport fixture, not a physical device test.
- Local Redis validation executes actual Lua commands but is not a live Upstash REST or production Redis verification.
- A fresh hosted deployment and Actions artifact for v1.4.0, real desktop/phone pairing, and live production Redis evidence are required before claiming committee acceptance.

## Observed results (current checkout)
| Test | Result |
|---|---|
| Aggregate verification, Node 24.24.0 | 12/12 command steps PASS |
| TypeScript & Vitest | 122/122 |
| Hosted API & artifact verifier | 22/22 |
| Week 1 regressions | 24/24 |
| Existing sync protocol & HTTP | 28/28 |
| Independent installed SDK | 3/3 |
| New Week 2 logic, crypto, request and relay tests | 17/17 |
| Real local Redis Lua integration | 1/1, multiple atomicity, capability, quota, TTL and revocation assertions |
| Week 2 browser | 12/12 checkpoints |
| Existing wallet production browser | 11/11 checkpoints |
| Existing sync browser | 10/10 checkpoints |
| Fiber runtime artifact + browser bootstrap | PASS |
| Production build | PASS |
| Node 22.24.0 rerun | 17/17 new logic tests and 1/1 Redis integration |
| Live production Upstash, physical phone, new hosted recovery | Not run |

Total distinct automated cases: **217** (122+22+24+28+3+17+1); browser checkpoints: **34** (12+11+10+1). Repeated runs are not counted again. All 12 required steps of the final local runner passed using a temporary real Redis 6.2.14 service and a compatible alternate local Chromium executable. The CI job specifies Redis 7.4 and Playwright Chromium; it has not yet been run on GitHub. An earlier local aggregate run could not connect to a daemon that had stopped; the final run kept Redis in the same command lifecycle, and both Node versions passed. No live Testnet claims are made.

Logs and redacted command-outcome JSON are in `docs/week2-v140-evidence/`. Historical v1.3.0/v1.3.1 reports are not new hosted evidence for this revision.
