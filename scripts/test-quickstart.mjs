#!/usr/bin/env node
/**
 * Follows docs/QUICKSTART.md literally in an empty folder: same commands, same files.
 * The only substitution is the SDK's tarball for its npm name. The CKB RPC is a stand-in,
 * the Fiber WASM node, IndexedDB, relay and both browsers are real.
 */
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { installRpcFixture } from './fiber-rpc-fixture.mjs';
const doc = readFileSync('docs/QUICKSTART.md', 'utf8'), { version } = JSON.parse(readFileSync('packages/browser-sdk/package.json', 'utf8'));
const tar = resolve(`releases/fibercontinuity-browser-sdk-${version}.tgz`), started = Date.now(), root = mkdtempSync(join(tmpdir(), 'fc-quickstart-')), dir = join(root, 'my-fiber-app');
assert(doc.includes(`fibercontinuity-browser-sdk-${version}.tgz`), 'Quickstart names an old SDK version');
const pass = m => console.log(`PASS ${m} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
let vite, browser;
const files = (from, to) => { for (const [, name, mode, body] of doc.slice(doc.indexOf(from), to ? doc.indexOf(to) : undefined).matchAll(/```\w+ file=(\S+)( replace-last-line)?\n([\s\S]*?)```/g)) {
  const path = join(dir, name); writeFileSync(path, mode ? readFileSync(path, 'utf8').trimEnd().split('\n').slice(0, -1).join('\n') + '\n' + body : body); } };
const shell = block => { const r = spawnSync('bash', ['-ec', block.replaceAll(/install @fibercontinuity\/browser-sdk$/gm, `install "${tar}"`)], { cwd: block.includes('mkdir') ? root : dir, encoding: 'utf8' }); if (r.status !== 0) throw Error(r.stderr || r.stdout); };
const command = from => /```sh\n([\s\S]*?)```/.exec(doc.slice(doc.indexOf(from)))[1];
async function serve() {
  vite?.kill(); vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '0', '--host', '127.0.0.1'], { cwd: dir });
  return new Promise((ok, no) => { let out = ''; const on = d => { out += d; const m = /http:\/\/127\.0\.0\.1:\d+\//.exec(out.replaceAll(/\u001b\[\d+m/g, '')); if (m) ok(m[0]); }; vite.stdout.on('data', on); vite.stderr.on('data', on); setTimeout(() => no(Error('vite did not start: ' + out)), 20_000).unref(); });
}
try {
  shell(command('## 1.')); files('## 2.', '## 6.'); pass('project created from steps 1-4');
  browser = await chromium.launch({ headless: true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? { executablePath: process.env.FC_CHROMIUM_EXECUTABLE } : {}) });
  let url = await serve(); const a = await (await browser.newContext()).newPage(), b = await (await browser.newContext()).newPage(), errors = [];
  for (const p of [a, b]) p.on('pageerror', e => errors.push(e.message));
  await a.goto(url); await a.getByRole('button', { name: 'Create link' }).click(); const link = a.locator('#link[href]'); await link.waitFor();
  await b.goto(await link.getAttribute('href')); const shows = (id, text) => b.waitForFunction(([i, t]) => document.getElementById(i).textContent === t, [id, text], { timeout: 15_000 });
  await shows('status', 'synced'); await shows('balance', '125.00000000'); assert(!b.url().includes('fc-sync'));
  await a.locator('#balance').fill('99.50000000'); await a.locator('#balance').blur(); const t = Date.now(); await shows('balance', '99.50000000'); const ms = Date.now() - t;
  await a.getByRole('button', { name: 'Revoke' }).click(); await shows('status', 'ended'); await shows('balance', '—'); assert.deepEqual(errors, []); pass(`two browsers synced; change visible after ${ms} ms; revoked`);

  shell(command('## 6.')); files('## 6.'); url = await serve() + 'node.html'; const key = () => randomBytes(32).toString('hex');
  const keys = { profile: 'fc-testnet-quickstart-' + randomBytes(6).toString('hex'), fiberKeyHex: key(), ckbKeyHex: key() };
  const open = async () => { const c = await browser.newContext(); await installRpcFixture(c, 'https://testnet.ckbapp.dev/'); const p = await c.newPage(); await p.goto(url); await p.waitForFunction(() => window.restore); return p; };
  const old = await open(), saved = await old.evaluate(([k, w]) => window.backup(k, w), [keys, 'quickstart passphrase']); await old.context().close();
  const fresh = await open(), attempt = (k, w, arc = saved.archive) => fresh.evaluate(([k, x, w]) => window.restore(k, x, w).then(r => r.nodeId, e => 'REFUSED ' + (e.code || e.message)), [k, arc, w]);
  assert.match(await attempt(keys, 'wrong passphrase!!'), /^REFUSED/); assert.match(await attempt({ ...keys, fiberKeyHex: key() }, 'quickstart passphrase'), /^REFUSED.*does not belong/);
  const broken = structuredClone(saved.archive); broken.ciphertext = (broken.ciphertext[0] === 'A' ? 'B' : 'A') + broken.ciphertext.slice(1); assert.match(await attempt(keys, 'quickstart passphrase', broken), /^REFUSED/);
  assert.equal(await fresh.evaluate(async () => (await indexedDB.databases()).length), 0);
  assert.equal(await attempt(keys, 'quickstart passphrase'), saved.nodeId); assert.equal(await attempt(keys, 'quickstart passphrase'), 'REFUSED TARGET_OCCUPIED');
  pass('real Fiber node moved to a second browser through the SDK; wrong password, wrong key, damaged archive and occupied target refused');
} finally { vite?.kill(); await browser?.close(); rmSync(root, { recursive: true, force: true }); }
