# Public API (SDK 1.2.0)

Package: `@fibercontinuity/browser-sdk`, MIT.

## `/sync`

| Export | Contract |
| --- | --- |
| `createSyncSource({getView, relayUrl?, fetcher?, onError?})` | Source of a read-only view. `relayUrl` defaults to `/api/sync`. |
| `source.createLink(label?)` | `{id, label, expiresAt, lastSeenAt, url(base)}`. Read `source.links()` again for a current `lastSeenAt`. Four links at most, 30 minutes each. |
| `source.publish()` | Sends the current view now. A heartbeat runs about every 4 seconds. |
| `source.revoke(id)` / `source.close()` | Revokes one link / all links. `close()` rejects if a link could not be revoked. |
| `createSyncCompanion({invitation, relayUrl?, onChange?})` | Starts at once. Throws on a malformed invitation. |
| `companion.state()` | `{status, view, lastUpdate, expiresAt}`. `view` is `null` when the data is too old. |
| `companion.subscribe(fn)` / `refresh()` / `close()` | Listen, poll now, stop. |

## `/relay` (server)

`createNodeRelay({store, allowedOrigins?, trustProxy?})` for node:http, Express and Vite. `createRelayHandler({store, allowedOrigins?, clientKey?})` for fetch-style servers. Stores: `redisStore()` and, for development, `memoryStore()`.

`createRelayHandler` uses forwarding headers for its per-client limit. If your platform does not overwrite them, pass `clientKey`.

## `/fiber-testnet`

`createTestnetNode({profile, fiberKeyHex, ckbKeyHex, ckbRpcUrl, acknowledge})` returns `start()`, `stop()`, `backup(password)`, `restore(archive, password)`, `startRestored()`, `retire()` (blocks the node in the old browser) and `running`. Needs `@nervosnetwork/fiber-js@0.10.1`.

Error `code` values: `ACKNOWLEDGEMENT_REQUIRED`, `CHANNELS_PRESENT`, `NODE_NOT_STOPPED`, `NODE_RUNNING`, `OPERATION_CONFLICT`, `ARCHIVE_MISMATCH`, `TARGET_OCCUPIED`, `INTERRUPTED_OTHER_RESTORE`, `RESTORED_DATA_MISSING`, `RESTORE_REQUIRED`, `IDENTITY_MISMATCH`.

## `/react`

`<CompanionView companion={companion}/>`, `useCompanion(companion)`, and `<FiberRecoveryPanel client={client}/>` for the simulation below. React 19.

## Root export: simulation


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
- `getRuntimeSupport(version)` reports that this observer is read-only.
- `createTestnetObserver({fiber,version,networkIdentity})` creates a read-only observer. The host supplies the actual provider, exact version and independently verified Testnet identity. No native recovery hooks are accepted. Backup/authenticate/preflight/restore reject with `RUNTIME_NOT_VERIFIED` without contacting the provider. `inspect()` uses existing Fiber JS observation methods; unavailable information must not be treated as empty state.

`@fibercontinuity/browser-sdk/react`:
`<FiberRecoveryPanel client={client}/>` provides local password, archive file import/export, preflight, explicit restore and minimal summary. React 19 is an optional peer dependency. The host owns client lifetime: remount with a new React key when replacing a client. Never persist passwords in application state outside the panel or analytics. No recovery controls are enabled for a real observer.
