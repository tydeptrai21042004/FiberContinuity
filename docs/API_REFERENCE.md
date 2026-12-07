# Public API (1.1.0 integration preview)

Package: `@fibercontinuity/browser-sdk` (local tarball, not claimed to be published on npm).

| Export | Contract |
| --- | --- |
| `createRecoveryClient()` | Returns an isolated synthetic `DemoRecoveryClient`. No user-supplied live adapter, no real database writes. |
| `client.support` | Immutable mode, recoveryEnabled, reason. |
| `client.inspect()` | Local snapshot; do not publish it. |
| `client.createBackup(password)` | Returns encrypted v2 archive. Password minimum 12 characters. |
| `parseArchive(text)` | Parses structural archive metadata, not proof of authenticity. |
| `client.authenticate(archive,password)` | Authenticates and decrypts internally; returns no raw native bytes. |
| `client.preflight(archive,password)` | Authenticates archive and assesses target without mutating it. |
| `isSafePreflight(result)` | True only for matching network, supported compatibility, safe target. Not a permanent authorization. |
| `client.restore(archive,password,progress?)` | Rechecks target under engine lock; restores only an empty synthetic target. |
| `client.simulateLoss()` | Clears in-memory synthetic records only. Refuses while another operation is active. |
| `publicRecoverySummary(report,support)` | Minimal public evidence without node IDs, snapshots, raw errors, credentials or archive content. |
| `ContinuityError` | Structured `code` and `recoveryUnsafe`. Other input/crypto errors may be ordinary Errors; never rely on raw exception text for public evidence. |

`@fibercontinuity/browser-sdk/fiber-wasm`:
- `inspectBrowserRecoveryReadiness()` checks browser prerequisites.
- `verifyCkbTestnetRpc(endpoint)` verifies chain response and RPC reachability, not provider identity.
- `getRuntimeSupport(version)` always denies real recovery in this preview.
- `createTestnetObserver({fiber,version,networkIdentity})` creates a read-only observer. The host supplies the actual provider, exact version and independently verified Testnet identity. No native recovery hooks are accepted. Backup/authenticate/preflight/restore reject with `RUNTIME_NOT_VERIFIED` without contacting the provider. `inspect()` uses existing Fiber JS observation methods; unavailable information must not be treated as empty state.

`@fibercontinuity/browser-sdk/react`:
`<FiberRecoveryPanel client={client}/>` provides local password, archive file import/export, preflight, explicit restore and minimal summary. React 19 is an optional peer dependency. The host owns client lifetime: remount with a new React key when replacing a client. Never persist passwords in application state outside the panel or analytics. No recovery controls are enabled for a real observer.
