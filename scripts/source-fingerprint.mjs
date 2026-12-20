/**
 * Exact deterministic identity of hosted recovery-critical application sources.
 * Do not hash node_modules or generated artifacts: this must match the CI
 * checkout and the Vercel build with the same tracked inputs.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
const projectRoot = new URL('../', import.meta.url);
const entrypoints = ['package.json', 'package-lock.json', 'vite.config.ts', 'public-testnet-config.json', 'index.html', 'vercel.json', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json'];
const directories = ['src', 'api', 'server', 'scripts'];
function walk(dir, root) {
  const result = [];
  for (const item of readdirSync(new URL(dir + '/', root), { withFileTypes: true })) {
    const path = dir + '/' + item.name;
    if (item.isDirectory()) result.push(...walk(path, root));
    else if (item.isFile() && /\.(?:ts|tsx|js|jsx|mjs|json|css|html)$/.test(item.name)) result.push(path);
  }
  return result;
}
export function sourceFingerprint(root = projectRoot) {
  const hash = createHash('sha256');
  for (const path of [...entrypoints, ...directories.flatMap(dir => walk(dir, root))].sort()) {
    hash.update(path + '\0');
    hash.update(readFileSync(new URL(path, root)));
    hash.update('\0');
  }
  return hash.digest('hex');
}
