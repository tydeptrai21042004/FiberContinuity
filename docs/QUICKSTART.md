# Developer quickstart

## Release status (application v1.4.0, SDK 1.1.0)
This is an integration preview, not a verified real-Fiber recovery release. The SDK supports simulated backup, import, authentication, preflight, restore and verification; actual Testnet provider observation is read-only. No real database changes are enabled by the SDK.

## Independent installation
From the repository root (Node 22 or 24):

```sh
npm ci --no-audit --no-fund
npm run sdk:test
npm run sdk:pack
```

A prebuilt tarball is also included under `releases/`. No root application dependencies are needed to install the tarball for the non-React simulation on Node 22. In a separate project:

```sh
mkdir recovery-consumer
cd recovery-consumer
npm init -y
npm install /absolute/path/to/releases/fibercontinuity-browser-sdk-1.1.0.tgz
```

Create `demo.mjs`:

```js
import {createRecoveryClient, isSafePreflight, publicRecoverySummary} from '@fibercontinuity/browser-sdk';
const client = createRecoveryClient();
const password = 'example-only-password';
const archive = await client.createBackup(password);
client.simulateLoss(); // synthetic state only
if (!isSafePreflight(await client.preflight(archive, password))) throw Error('Blocked');
const result = await client.restore(archive, password);
console.log(publicRecoverySummary(result, client.support));
```

Run `node demo.mjs`. For a browser application, use the examples:

```sh
cd examples/vanilla-typescript
npm install
npm run dev
```

Or use `examples/react-fiber-dapp` with the same commands. In each, create/download the encrypted archive, simulate loss, validate the target, confirm restore and inspect the result. These examples depend on the tarball, not internal repository source. Run `npm run build` inside each to verify independent bundling.

For the current experimental browser lab, from repository root run `npm ci && npm run dev`. Do not treat a successful simulated result, the historical 0.9.1 lab, or the current Fiber JS 0.10.1 bootstrap as a supported real recovery workflow.

## Unified verification

The repository has exactly one workflow: `.github/workflows/hosted-testnet.yml`.
Run **FiberContinuity CI and Spark verification** in GitHub Actions. It builds
and checks the root app, installs the SDK tarball in an independent consumer,
builds both examples, and exercises their production bundles in isolated
Chromium contexts. Default-branch runs also check the exact hosted deployment
and attempt the disposable Testnet lab. These are separate evidence categories.

To reproduce the independent browser tests locally from the root:

```sh
npm run sdk:test
npm --prefix examples/vanilla-typescript install
npm --prefix examples/vanilla-typescript run build
npm --prefix examples/react-fiber-dapp install
npm --prefix examples/react-fiber-dapp run build
npx playwright install chromium
npm run sdk:test:browser
```

The browser test downloads an encrypted synthetic archive from one context,
imports it into another, rejects an occupied target and incorrect password,
and verifies synthetic recovery after simulated loss. It does not connect to
Fiber or establish real-world storage safety.
