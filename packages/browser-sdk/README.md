# @fibercontinuity/browser-sdk

Let users follow a wallet on another device without copying keys, and move a stopped, zero-channel Fiber Testnet node to a new browser.

```js
import { createSyncSource, createSyncCompanion } from '@fibercontinuity/browser-sdk/sync';

const source = createSyncSource({ getView });              // device A
const link = await source.createLink('Phone');
createSyncCompanion({ invitation: link.url(pageUrl), onChange: render }); // device B
```

| Import | Use |
| --- | --- |
| `/sync` | Encrypted, read-only sync |
| `/relay` | Host the relay yourself (memory or Upstash Redis) |
| `/react` | `CompanionView`, `useCompanion` |
| `/fiber-testnet` | Real backup, restore and move of a zero-channel Testnet node |
| root, `/fiber-wasm` | Recovery simulation, readiness checks, read-only observer |

**Limits:** Testnet only. Nodes with channels are refused. Not audited. Do not use with real funds.

[Quickstart](https://github.com/tydeptrai21042004/FiberContinuity/blob/main/docs/QUICKSTART.md) · [API](https://github.com/tydeptrai21042004/FiberContinuity/blob/main/docs/API_REFERENCE.md) · MIT
