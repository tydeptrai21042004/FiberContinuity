import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
const out = 'packages/browser-sdk/dist';
rmSync(out, {recursive: true, force: true});
const local = 'node_modules/typescript/bin/tsc';
const command = existsSync(local) ? process.execPath : 'tsc';
const args = [...(existsSync(local) ? [local] : []), '-p', 'tsconfig.sdk.json'];
const result = spawnSync(command, args, {stdio:'inherit', shell: process.platform === 'win32' && command === 'tsc'});
if (result.status !== 0) process.exit(result.status ?? 1);
// TypeScript bundler resolution permits extensionless imports in source. The published
// ESM artifact must also work in native Node/browser ESM, so normalize relative specifiers.
function walk(dir) {
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.d.ts')) {
      const source = readFileSync(path,'utf8');
      writeFileSync(path, source.replace(/(\b(?:from\s*|import\s*\(\s*|import\s+))(['"])(\.\.?\/[^'"\n]+)\2/g,
        (all, prefix, quote, spec) => /\.[a-z0-9]+$/i.test(spec) ? all : `${prefix}${quote}${spec}.js${quote}`));
    }
  }
}
walk(out);
// The relay is plain server JavaScript: ship exactly the file the app deploys.
mkdirSync(join(out, 'relay'), {recursive: true});
copyFileSync('server/syncRelay.mjs', join(out, 'relay/syncRelay.js'));
