# Architecture (v1.4.0)

## Wallet-view synchronization

The read-only wallet workspace is separate from node backup and restore. The public wallet API validates CKB Testnet address/network and complete live-cell capacity. The source projects a minimal observation and uses Web Crypto to encrypt separate snapshots for each companion. The relay validates capability hashes and stores opaque ciphertext and expiry in Redis. The companion verifies AES-GCM authentication, session and monotonic sequence before showing fresh observations.

```mermaid
flowchart LR
  A[Source wallet] -->|Read-only observation| B[CKB Testnet API]
  A -->|Encrypted snapshot| C[Vercel sync API]
  C --> D[(Redis relay)]
  D -->|Ciphertext via API| E[Companion browser]
  E --> F[Authenticated read-only view]
  E --> G[Optional encrypted local invitation]
  A --> H[Separate local recovery lab]
```

QR rendering is local. The encrypted companion bookmark is not a wallet backup; signing secrets and channel/database archives never enter the synchronization flow. See [security](SECURITY.md) and [multi-device setup](MULTI_DEVICE_SYNC.md).

## Goal

FiberContinuity turns an official/native Fiber backup/restore primitive into a browser-facing continuity workflow with explicit safety gates and verifiable recovery evidence.

```text
Application UI
    │
    ▼
FiberContinuity
    │
    ├─ consistent checkpoint
    ├─ authenticated encrypted archive
    ├─ fail-closed preflight
    ├─ fail-closed rollback checkpoint
    ├─ native restore / rollback-on-exception
    ├─ restart + stabilization
    └─ before/after verification
    │
    ▼
FiberAdapter
    │
    ▼
Pinned official/native Fiber integration
```

## Adapter boundary

Only the adapter may define runtime-specific recovery behavior. Core code sees:

- a normalized `FiberSnapshot`;
- opaque native backup bytes;
- an optional atomic `createRecoveryCheckpoint()`;
- an optional/required host-specific `assessRestoreTarget()` decision; and
- an optional Fiber-aware `waitForRecoveryStable()` hook.

This keeps undocumented database/storage assumptions out of the continuity engine.

## Archive format v2

A v2 archive has only two top-level fields:

```json
{
  "manifest": {},
  "ciphertext": "base64..."
}
```

The encrypted envelope contains:

```text
schemaVersion
snapshot
nativeBackup (base64)
```

This avoids publishing node IDs, channel IDs, balances, payment IDs, invoice IDs, and network identity in the archive header.

The public manifest contains cryptographic parameters and a non-authenticating SHA-256 ciphertext corruption digest. AES-GCM authenticates the encrypted envelope, while the immutable public header fields used by the decryptor are included as AAD.

## Backup consistency

Preferred path:

```text
adapter.createRecoveryCheckpoint()
       ├─ snapshot
       └─ native bytes
```

Fallback path:

```text
inspect A → export native backup → inspect B
```

If observable state differs between A and B, backup creation aborts instead of packaging an obviously inconsistent snapshot/backup pair.

## Restore state machine

```text
ARCHIVE LOADED
      │
      ▼
STRUCTURE + CORRUPTION CHECK
      │
      ▼
AUTHENTICATED DECRYPT
      │
      ▼
NETWORK IDENTITY ─ mismatch ─────────> BLOCKED
      │
      ▼
VERSION POLICY ─ review/blocked ─────> BLOCKED
      │
      ▼
TARGET SAFETY ─ review/blocked ──────> BLOCKED
      │
      ▼
ROLLBACK CHECKPOINT
      │ operational failure → BLOCKED
      │ unsupported → continue without rollback
      │
      ▼
NATIVE RESTORE
      │ exception
      ├──────────────────────────────> ROLLBACK ATTEMPT
      ▼
RESTART / RECONNECT
      │ exception
      ├──────────────────────────────> ROLLBACK ATTEMPT
      │
      ▼
STABILIZATION / RECONCILIATION WAIT
      │ exception
      ├──────────────────────────────> ROLLBACK ATTEMPT
      ▼
POST-RESTORE SNAPSHOT
      │
      ▼
FIELD-AWARE VERIFICATION
      │
      ├─ hard mismatch ──────────────> UNSAFE
      ├─ warning / unavailable ──────> DEGRADED
      └─ all supported checks pass ─> HEALTHY
```

## Capability-aware verification

Every snapshot declares coverage for channels, payments, and invoices:

- `full`: compare all normalized fields;
- `metadata`: compare only fields the adapter deliberately exposes; or
- `unavailable`: report `UNKNOWN` rather than manufacturing a PASS.

For the deterministic demo all three record families are `full`. The current conservative `FiberJsAdapter` parses Fiber 0.9.x channel identity, nested `state_name`, and balances when present; channel coverage is `full` only when both balances are actually observable, otherwise it falls back to `metadata`. Payment/invoice history remains `unavailable` until a pinned upstream integration exposes those records explicitly.

## Deployment boundary

The deterministic recovery demo and archive workflow remain local-first. For actual public observations and companion sharing, Vercel serves API functions and uses optional server-side Redis. These services are outside the archive recovery trust boundary and receive no native database backup. Production has no in-memory relay fallback.
