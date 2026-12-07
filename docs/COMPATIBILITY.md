# Compatibility matrix

| Environment | Status |
| --- | --- |
| Node 22, simulation package | Independently installed and tested |
| Node 24, simulation | CI target; not locally verified |
| React 19 | Component and standalone consumer supplied; requires dependency install/build test |
| Fiber JS 0.9.1 | Original experimental lab and read-only observer; no SDK mutation |
| Other Fiber versions | Not validated; no SDK mutation |
| Mainnet, funded channels, partial restoration, version migration | Unsupported |

Do not change the root Fiber JS version without validating API, WASM worker lifecycle, schema and runtime compatibility. A released version number does not establish that the exact browser artifact contains a verified flush barrier.
