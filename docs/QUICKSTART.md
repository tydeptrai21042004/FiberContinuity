# Quickstart: wallet sync in your own app

You will build a page that shares a read-only wallet view and a second page that follows it live. Then, optionally, back up a real Fiber Testnet node and move it to another browser.

You need Node.js 22 or 24. No account, no Redis and no wallet key are needed for local development.

Every code block with a file name is run exactly as written by `npm run test:quickstart`.

## 1. Create a project

```sh
mkdir my-fiber-app && cd my-fiber-app
npm init -y
npm pkg set type=module
npm install @fibercontinuity/browser-sdk
npm install --save-dev vite@7
```

> Until the package is on npm, install the file from the repository instead: `npm install /path/to/FiberContinuity/releases/fibercontinuity-browser-sdk-1.2.0.tgz`

## 2. Run a relay next to your dev server

The relay only stores ciphertext. In development it can live in memory.

`vite.config.js`

```js file=vite.config.js
import { defineConfig } from 'vite';
import { createNodeRelay, memoryStore } from '@fibercontinuity/browser-sdk/relay';

const relay = {
  name: 'dev-relay',
  configureServer(server) {
    server.middlewares.use('/api/sync', createNodeRelay({ store: memoryStore() }));
  }
};
export default defineConfig({ plugins: [relay] });
```

## 3. Share a wallet view

`index.html`

```html file=index.html
<!doctype html>
<html lang="en">
  <body>
    <h1>My wallet</h1>
    <p>Balance: <input id="balance" value="125.00000000"> CKB</p>
    <button id="share">Create link</button>
    <button id="stop" disabled>Revoke</button>
    <p><a id="link" target="_blank" rel="noopener"></a></p>
    <script type="module" src="/source.js"></script>
  </body>
</html>
```

`source.js`

```js file=source.js
import { createSyncSource } from '@fibercontinuity/browser-sdk/sync';

const $ = id => document.getElementById(id);
const source = createSyncSource({
  // Replace this with your wallet's own data. Unknown fields are dropped, so keys cannot leak.
  getView: () => ({
    observedAt: new Date().toISOString(),
    address: 'ckt1example',
    capacityCKB: $('balance').value,
    balanceObservedAt: new Date().toISOString(),
    balanceState: 'fresh',
    node: null
  })
});

$('share').onclick = async () => {
  const link = await source.createLink('Phone');
  $('link').href = link.url(new URL('/companion.html', location.href).href);
  $('link').textContent = 'Open this private link on the other device';
  $('stop').disabled = false;
  $('stop').onclick = () => source.revoke(link.id);
};
$('balance').onchange = () => source.publish(); // send a change at once
```

The balance must have exactly eight decimals. A link works for 30 minutes, and anyone who has it can read the view.

## 4. Follow it on another device

`companion.html`

```html file=companion.html
<!doctype html>
<html lang="en">
  <body>
    <h1>Companion</h1>
    <p id="status">connecting</p>
    <p id="balance">—</p>
    <script type="module" src="/companion.js"></script>
  </body>
</html>
```

`companion.js`

```js file=companion.js
import { createSyncCompanion } from '@fibercontinuity/browser-sdk/sync';

const invitation = location.hash;
history.replaceState(null, '', location.pathname); // keep the secret out of history and screenshots

createSyncCompanion({
  invitation,
  onChange({ status, view }) {
    document.getElementById('status').textContent = status;
    // `view` is null whenever the data is too old to trust.
    document.getElementById('balance').textContent = view?.capacityCKB ?? '—';
  }
});
```

Start it and open the printed address. Create a link, open it in a second browser, then change the balance:

```sh
npx vite
```

| `status` | Meaning |
| --- | --- |
| `synced` | Live |
| `source-background` | The source tab is hidden; updates can be slower |
| `source-stale` | The source stopped sending |
| `offline` | This device cannot reach the relay; it retries by itself |
| `ended` | Expired or revoked; ask for a new link |

With React 19, use the ready-made view: `import { CompanionView } from '@fibercontinuity/browser-sdk/react'` and render `<CompanionView companion={companion} />`.

## 5. Go to production

Use Upstash Redis for storage, and put the relay on the same origin as your page. For a fetch-style server such as a Next.js route handler:

```js
import { createRelayHandler, redisStore } from '@fibercontinuity/browser-sdk/relay';
export const POST = createRelayHandler({ store: redisStore() });
```

Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on the server only. If the relay is on another origin, list your sites in `allowedOrigins`, export the same handler as `OPTIONS`, and pass `relayUrl` to both `createSyncSource` and `createSyncCompanion`.

## 6. Optional: move a real Testnet node to another browser

This works only for a **stopped Testnet node with zero channels**. A node with channels is refused.

```sh
npm install @nervosnetwork/fiber-js@0.10.1
```

`node.html`

```html file=node.html
<!doctype html>
<html lang="en">
  <body>
    <h1>Fiber Testnet node</h1>
    <script type="module" src="/node.js"></script>
  </body>
</html>
```

`node.js`

```js file=node.js
import { createTestnetNode, ZERO_CHANNEL_ACKNOWLEDGEMENT } from '@fibercontinuity/browser-sdk/fiber-testnet';

const open = keys => createTestnetNode({
  ...keys,
  ckbRpcUrl: 'https://testnet.ckbapp.dev/',
  acknowledge: ZERO_CHANNEL_ACKNOWLEDGEMENT
});

// Old browser: returns the encrypted archive.
window.backup = async (keys, password) => {
  const node = await open(keys);
  const { nodeId } = await node.start();
  await node.stop();
  return { nodeId, archive: await node.backup(password) };
};

// New browser: same profile name and the same two keys, moved separately from the archive.
window.restore = async (keys, archive, password) => {
  const node = await open(keys);
  await node.restore(archive, password); // can be repeated safely after a crash
  const { nodeId } = await node.startRestored();
  await node.stop();
  return { nodeId };
};
```

Fiber needs two response headers, and Vite must not pre-bundle it. Replace the last line of `vite.config.js`:

```js file=vite.config.js replace-last-line
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
export default defineConfig({ plugins: [relay], server: { headers }, optimizeDeps: { exclude: ['@nervosnetwork/fiber-js', '@fibercontinuity/browser-sdk'] } });
```

After the move, call `node.retire()` in the old browser. **Never run the same node in two places.**

Next: [API reference](API_REFERENCE.md) · [Integration guide](INTEGRATION_GUIDE.md) · [Security model](SECURITY.md)
