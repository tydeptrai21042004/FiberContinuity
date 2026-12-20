# Runtime and compatibility (v1.4.0)

| Environment | Status |
| --- | --- |
| Node 22 / 24 | CI matrix; Node 24.24.0 final suite and Node 22.24.0 new Week 2 regression/Redis rerun passed |
| React 19 | Application and SDK React integration preview |
| Fiber JS 0.9.1 | Historical experimental runtime only; not the current runtime |
| Fiber JS 0.10.1 | Exact npm artifact pinned; current package bootstrap and storage checks passed |
| SDK 1.1.0 | Private installable simulation/read-only preview; no actual provider mutation |
| Local Redis 6.2.14 | Actual Lua integration passed; CI specifies Redis 7.4, hosted run pending |
| Chromium | Local alternate compatible browser; standard Actions installs Playwright Chromium |
| Other Fiber versions, cross-version migration, funded/mainnet channels | Not supported |

A physical IndexedDB schema match is not a logical record migration guarantee. Resolved runtime shutdown, writer exclusion and a dedicated empty recovery target are mandatory; stop failure blocks cold access. Earlier v1.3.0 local Testnet recovery is historical; v1.4.0 requires fresh hosted evidence. See [validation](SYNC_VALIDATION.md) and [upstream notes](UPSTREAM_NOTES.md).
