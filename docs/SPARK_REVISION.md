> **Historical reference.** Historical revision notes. See [current progress](SPARK_WEEK1_WEEK2.md) and [acceptance](RELEASE_ACCEPTANCE.md).

# Spark committee revision — deliverables and status

The original proposal's four-week duration and $300 request are retained. Deliverable scope is expanded from a reference prototype to an installable, versioned browser SDK, optional React recovery panel, independent TypeScript and React examples, and a dedicated integration/technical pitfalls guide. The current preview provides synthetic recovery and read-only real Testnet observation; real recovery remains funded work, not a completed milestone.

| Week | Deliverable | Funding | Acceptance |
| --- | --- | ---: | --- |
| 1 | Runtime compatibility | $70 | Exact runtime artifact, schema and shutdown/write barrier validated |
| 2 | SDK real adapter integration | $100 | Installable SDK supports safe zero-channel cold recovery on that pinned runtime |
| 3 | Independent integration and Testnet evidence | $80 | Fresh consumer app runs real backup/restore/restart into isolated clean profile, negative cases pass |
| 4 | Technical guide and release | $50 | Updated API, technical pitfalls, troubleshooting, reproducible reports, public release and feedback |

The ready-to-use deliverable must include a public package or GitHub release artifact, typed API, minimal independent consumer, optional React UI, test results, and clear supported-runtime matrix. Independent installation of the simulation package is already possible; full real adoption is contingent on the runtime acceptance criteria. No Mainnet, funded channels, partial restoration or cross-version migration. No new backend. Confirm an open-source license before public distribution.

## Unified automated verification

One GitHub Actions workflow performs application checks, independent SDK
installation, example production builds, synthetic browser recovery tests,
and a separate hosted Testnet lab verification. The latter runs only on the
trusted default branch and requires the exact deployed source fingerprint.
The workflow summary and retained artifacts distinguish simulated recovery,
experimental hosted results, and outstanding independent real SDK recovery.
A green synthetic browser run cannot establish real runtime support.
