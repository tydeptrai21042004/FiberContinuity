import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json',root)));
const lock = JSON.parse(readFileSync(new URL('package-lock.json',root)));
const entry = require.resolve('@nervosnetwork/fiber-js');
const installed = JSON.parse(readFileSync(join(dirname(entry),'../package.json')));
const expected = '0.10.1';
const locked = lock.packages?.['node_modules/@nervosnetwork/fiber-js'];
if (pkg.dependencies['@nervosnetwork/fiber-js'] !== expected || installed.version !== expected ||
    locked?.version !== expected || !/^sha512-[A-Za-z0-9+/=]+$/.test(locked.integrity || '')) {
  throw new Error('Pinned Fiber runtime and dependency lockfile do not agree.');
}
const hash = createHash('sha256').update(readFileSync(entry)).digest('hex');
const expectedHash = '5873d2c131a855c75656fe745fc9a9b0d8b30be040d18ba9a76a12c23b816fad';
if (hash !== expectedHash) throw new Error('Installed Fiber distribution hash differs from reviewed npm artifact.');
console.log(JSON.stringify({runtime:expected, npmIntegrity:locked.integrity, bundledDistributionSHA256:hash,
  scope:'artifact identity only; not a recovery or shutdown certification'},null,2));
