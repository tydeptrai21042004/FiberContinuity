# Runtime and compatibility (v1.6.0)

| Environment | Status |
| --- | --- |
| Node 22 / 24 | CI matrix; v1.6.0 verified locally on Node 22 |
| React 19 | Application and SDK React integration preview |
| Fiber JS 0.9.1 | Historical experimental runtime only; not the current runtime |
| Fiber JS 0.10.1 | Exact npm artifact pinned; current package bootstrap and storage checks passed |
| SDK 1.2.0 | Sync, self-hosted relay, React view, and real backup/restore for stopped zero-channel Testnet nodes |
| Redis 7.0 (local), 7.4 (CI) | Actual Lua integration |
| Chromium | Automated |
| Safari / iPhone | Pairing only, not verified yet; desktop WebKit runs as an informational CI job. Running a Fiber node on iPhone is untested |
| Other Fiber versions, cross-version migration, funded/mainnet channels | Not supported |

A physical IndexedDB schema match is not a logical record migration guarantee. Resolved runtime shutdown, writer exclusion and a dedicated empty recovery target are mandatory; stop failure blocks cold access. See [acceptance](RELEASE_ACCEPTANCE.md) and [upstream notes](UPSTREAM_NOTES.md).
