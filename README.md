# FiberContinuity

Follow a CKB Testnet wallet on several devices without copying its keys, and back up or move a zero-channel Fiber Testnet node.

**App v1.6.0 · SDK 1.2.0 · Fiber JS 0.10.1 · MIT · Testnet only, not audited**

[Live app](https://fiber-continuity.vercel.app/) · [Is pairing working?](https://fiber-continuity.vercel.app/api/health) · [What is proven, and what is not](docs/RELEASE_ACCEPTANCE.md)

## Use it in your app

```bash
npm install @fibercontinuity/browser-sdk   # not on npm yet: use the file in releases/
```

The [quickstart](docs/QUICKSTART.md) goes from an empty folder to two synced browsers. A test runs it exactly as written.

## Run this repository

```bash
npm ci
npm run demo:sync     # wallet and relay with synthetic data, no accounts needed
npm run verify:all    # every local check; needs Chromium and a disposable Redis
```

## Limits

- Companions are read-only. A link is a read permission: anyone who has it can use it until it expires (30 minutes) or is revoked.
- Nodes with channels, Mainnet, moves between Fiber versions, and the same node running in two places are not supported. [Why](docs/MIGRATION_DECISION.md)

## Documentation

| For | Read |
| --- | --- |
| Users | [Follow a wallet on several devices](docs/MULTI_DEVICE_SYNC.md) |
| Developers | [Quickstart](docs/QUICKSTART.md) · [Integration](docs/INTEGRATION_GUIDE.md) · [API](docs/API_REFERENCE.md) · [Pitfalls](docs/TECHNICAL_PITFALLS.md) |
| Reviewers | [Acceptance](docs/RELEASE_ACCEPTANCE.md) · [Verification](docs/HOW_TO_VERIFY.md) · [Device test kit](docs/DEVICE_TEST_KIT.md) · [Roadmap](docs/ROADMAP.md) |
| Maintainers | [Deployment and pairing errors](docs/VERCEL_DEPLOY.md) · [Security](docs/SECURITY.md) · [Architecture](docs/ARCHITECTURE.md) |

Older records are in [docs/history](docs/history/README.md).
