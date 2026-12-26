# Acceptance status (v1.6.0)

Status words: **Local** = proven by an automated test in this repository. **Live** = proven on the deployed site. **Open** = not proven yet. Nothing here is a committee decision or a security certification.

| Requirement | Test | Status |
| --- | --- | --- |
| Pairing with wrong device clocks | `test:reliability` P1, P2, P10 | Local |
| One caller cannot block pairing | `test:relay`, `test:week2:redis`, P7 | Local |
| Source links survive a reload | P3, P3b, P3c | Local |
| Background source is shown as such | P4 | Local |
| Balance change visible within 5 s after it is observed | P5 | Local |
| Outage and network switch | P6, P9 | Local, simulated network |
| Everything together under production headers | `test:production-stack` | Local: real functions and Redis |
| Clear screens for first use, connecting and connected | `test:ui` | Local, automated; not a study with real users |
| Source sees whether a link is in use | `test:ui`, `test:week2:redis` | Local |
| Pairing without Redis, two separate server processes | `test:relay` | Local: real Vercel client, cache service stand-in |
| Random network faults | `test:chaos` | Local |
| Moved node cannot be started again in the old browser | `test:migration` | Local; that browser only |
| Real zero-channel node moves from browser A to clean browser B | `test:migration`, 10 runs | Local: real Fiber WASM, CKB RPC stand-in |
| Wrong password, wrong key, damaged file, occupied target, interrupted restore | `test:migration` | Local |
| SDK: pairing, relay and node move from the docs alone | `test:quickstart` | Local, automated |
| Pairing on the deployed site | `check:live-relay`, every 6 hours | **Open** — failed when checked on 24 December 2026 |
| Live pairing green for 3 days | **Live pairing check** workflow | **Open** |
| Android Chrome and iPhone Safari on Wi-Fi and 4G | [Device test kit](DEVICE_TEST_KIT.md) | **Open** |
| 10 migrations with the public Testnet RPC | hosted workflow, `--live-rpc` | **Open** |
| A new developer integrates it in under 30 minutes | [Device test kit](DEVICE_TEST_KIT.md#developer-trial) | **Open** |
| Package on npm | — | **Open** |

Not supported: Mainnet, nodes with channels, cross-version moves, and the same node active in two places.
