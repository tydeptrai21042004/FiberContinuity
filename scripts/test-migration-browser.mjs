#!/usr/bin/env node
/**
 * Week 3: move a stopped, zero-channel Fiber node from browser A to a clean browser B.
 * Real Fiber WASM, real IndexedDB, production build, two isolated browser profiles.
 *   node scripts/test-migration-browser.mjs --runs 10               CKB RPC stand-in (no internet)
 *   node scripts/test-migration-browser.mjs --runs 10 --live-rpc    public CKB Testnet RPC
 * Needs `npm run build` first. Every run also proves that each bad case is refused.
 */
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import settings from '../public-testnet-config.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };
import { sourceFingerprint } from './source-fingerprint.mjs';
import { installRpcFixture } from './fiber-rpc-fixture.mjs';
const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
const runs = Number(arg('--runs') || 1), live = process.argv.includes('--live-rpc');
if (!Number.isInteger(runs) || runs < 1 || runs > 100) throw Error('--runs must be 1-100');
const PASS = 'synthetic archive passphrase', dir = mkdtempSync(join(tmpdir(), 'fc-migrate-'));
const server = await preview({ preview: { port: 0, host: '127.0.0.1' } }), url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ headless: true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? { executablePath: process.env.FC_CHROMIUM_EXECUTABLE } : {}) });

async function device() { const context = await browser.newContext({ acceptDownloads: true }); if (!live) await installRpcFixture(context, settings.rpcUrl); return context; }
async function lab(context) {
  const page = await context.newPage(); page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto(url); await page.getByRole('button', { name: /Real Fiber testnet/i }).click();
  const field = name => page.getByLabel(name), status = page.locator('p', { hasText: 'Current operation:' });
  const act = async (name, timeout = 90_000) => {
    await page.getByRole('button', { name }).click();
    await page.waitForFunction(() => { const p = [...document.querySelectorAll('p')].find(x => x.textContent.startsWith('Current operation:')); return p && !p.textContent.endsWith('…'); }, null, { timeout });
    return (await status.textContent()).replace('Current operation: ', '');
  };
  const nodeId = async () => /Node: (\S+)/.exec(await page.locator('p', { hasText: 'IndexedDB:' }).last().textContent())?.[1];
  return { page, field, act, nodeId };
}
async function fill(b, secrets, password = PASS) {
  await b.field(/Unique testnet profile/).fill(secrets.profile); await b.field(/Original Fiber identity secret/).fill(secrets.node);
  await b.field(/Original CKB signing secret/).fill(secrets.ckb); await b.field(/Archive passphrase/).fill(password);
}
const importFile = (b, path) => b.field(/Re-import the SAVED archive/).setInputFiles(path);
const must = (ok, message) => { if (!ok) throw Error(message); };
const refused = (text, pattern, what) => must(/^BLOCKED/.test(text) && pattern.test(text), `${what} was not refused as expected: ${text}`);

async function once(n) {
  const started = Date.now(), result = { run: n, ok: false, migrated: false, refused: {} }, contexts = [];
  let stage = 'A-start';
  try {
    // --- browser A: create, stop, back up
    const A = await device(); contexts.push(A); const a = await lab(A);
    await a.page.getByRole('button', { name: /Generate two independent/ }).click();
    const secrets = { profile: await a.field(/Unique testnet profile/).inputValue(), node: await a.field(/Original Fiber identity secret/).inputValue(), ckb: await a.field(/Original CKB signing secret/).inputValue() };
    let text = await a.act(/Start new zero-channel/); must(/completed/.test(text), text);
    const original = await a.nodeId(); must(/^(0x)?[0-9a-f]{66}$/.test(original || ''), 'No node identity in A');
    stage = 'A-backup'; text = await a.act(/Stop Fiber workers/); must(/completed/.test(text), text);
    await a.field(/Archive passphrase/).fill(PASS); text = await a.act(/Create authenticated cold archive/); must(/completed/.test(text), text);
    const [download] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: /Download .fcr.json/ }).click()]);
    const good = join(dir, `run-${n}.fcr.json`), bad = join(dir, `run-${n}-damaged.fcr.json`); await download.saveAs(good);
    const raw = readFileSync(good, 'utf8'); result.archiveBytes = raw.length;
    must(![secrets.node, secrets.ckb, PASS, original.replace(/^0x/, '')].some(x => raw.includes(x)), 'Archive exposes a secret or the node identity');
    const damaged = JSON.parse(raw), at = Math.floor(damaged.ciphertext.length / 2); damaged.ciphertext = damaged.ciphertext.slice(0, at) + (damaged.ciphertext[at] === 'A' ? 'B' : 'A') + damaged.ciphertext.slice(at + 1);
    writeFileSync(bad, JSON.stringify(damaged));
    stage = 'A-retire'; text = await a.act(/After a move: block this node/); must(/completed/.test(text), text);
    await a.page.close(); const again = await lab(A); await fill(again, { ...secrets, profile: secrets.profile + '-x' });
    refused(await again.act(/Start new zero-channel/), /moved to another device/, 'Moved node under a new profile name'); result.refused.startAfterMove = true;
    await A.close(); contexts.length = 0; // device A is gone

    // --- browser B: clean profile; bad inputs first
    const B = await device(); contexts.push(B); let b = await lab(B);
    must((await b.page.evaluate(async () => (await indexedDB.databases()).length)) === 0, 'Browser B is not clean');
    stage = 'B-wrong-password'; await fill(b, secrets, 'not the right passphrase'); await importFile(b, good);
    refused(await b.act(/Prepare offline recovery/), /password|decrypt|authenticat|corrupt/i, 'Wrong password'); result.refused.wrongPassword = true;
    stage = 'B-damaged'; await fill(b, secrets); await importFile(b, bad);
    refused(await b.act(/Prepare offline recovery/), /password|decrypt|authenticat|corrupt|checksum/i, 'Damaged file'); result.refused.damagedFile = true;
    stage = 'B-wrong-key'; await fill(b, { ...secrets, node: '1'.repeat(64) }); await importFile(b, good);
    refused(await b.act(/Prepare offline recovery/), /does not belong to the node/, 'Wrong identity key'); result.refused.wrongIdentityKey = true;
    must((await b.page.evaluate(async () => (await indexedDB.databases()).length)) === 0, 'A refused import wrote to storage'); result.refused.withoutWriting = true;

    // --- interrupted restore: the page dies as soon as the durable marker says "mutating"
    stage = 'B-interrupt'; const cut = await B.newPage(); await cut.close(); await b.page.close();
    const mode = ['before-write', 'after-schema', 'after-commit'][(n - 1) % 3]; result.interruption = mode;
    const dying = await B.newPage(); dying.on('dialog', d => d.accept().catch(() => {}));
    await dying.addInitScript(m => {
      // Freeze the page at an exact point, then the test kills it: like a crash or a closed laptop.
      const freeze = () => { window.__frozen = true; return new Promise(() => {}); };
      if (m === 'before-write') { const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (name, v) { if (v !== undefined && String(name).includes('fc-testnet-')) { freeze(); return {}; } return open.apply(this, arguments); }; }
      else if (m === 'after-commit') { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(v).includes('"readback-verified"')) { freeze(); throw new Error('frozen'); } return set.call(this, k, v); }; }
      else { const tx = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (s, k) { if (k === 'readwrite' && this.name.includes('fc-testnet-')) { freeze(); throw new Error('frozen'); } return tx.apply(this, arguments); }; }
    }, mode);
    await dying.goto(url); await dying.getByRole('button', { name: /Real Fiber testnet/i }).click();
    const d = { page: dying, field: x => dying.getByLabel(x) }; await fill(d, secrets); await importFile(d, good);
    await dying.getByRole('button', { name: /Prepare offline recovery/ }).click(); await dying.getByRole('button', { name: /^Restore whole profile/ }).click({ timeout: 60_000 });
    await dying.waitForFunction(() => window.__frozen, null, { timeout: 60_000 }); await dying.close({ runBeforeUnload: false });
    stage = 'B-resume:' + mode; b = await lab(B); await fill(b, secrets);
    must(await b.page.getByRole('button', { name: /Start new zero-channel/ }).isDisabled(), 'Node start allowed during an unfinished restore'); result.refused.startAfterInterruption = true;
    await importFile(b, good); text = await b.act(/Prepare offline recovery/); must(/completed/.test(text), text);
    // Complete data must be verified, never written a second time.
    if (mode === 'after-commit') { refused(await b.act(/Retry interrupted restore/), /already contains records/, 'Rewrite of a complete restore'); result.refused.rewriteOfCompleteRestore = true; }
    text = await b.act(mode === 'after-commit' ? /verify bytes without rewriting/ : /Retry interrupted restore/); must(/completed/.test(text), text);

    stage = 'B-restart'; text = await b.act(/Explicitly restart and inspect/); must(/completed/.test(text), text);
    must(await b.nodeId() === original, 'Identity changed after migration'); result.migrated = true; result.sameIdentity = true;
    stage = 'B-occupied'; text = await b.act(/Stop Fiber workers/); must(/completed/.test(text), text); await importFile(b, good);
    refused(await b.act(/^Restore whole profile/), /Occupied target/, 'Occupied target'); result.refused.occupiedTarget = true;
    result.ok = true;
  } catch (error) { result.failedStage = stage; result.error = String(error.message).split('\n')[0].replace(/[0-9a-f]{40,}/gi, '[redacted]').slice(0, 300); }
  finally { for (const c of contexts) await c.close().catch(() => {}); }
  result.durationMs = Date.now() - started; return result;
}
const results = [];
try {
  for (let n = 1; n <= runs; n++) { const r = await once(n); results.push(r); console.log(`${r.ok ? 'PASS' : 'FAIL'} run ${n}/${runs} (${(r.durationMs / 1000).toFixed(1)} s, interruption ${r.interruption || '-'})${r.ok ? '' : ` at ${r.failedStage}: ${r.error}`}`); }
} finally { await browser.close(); await server.close(); rmSync(dir, { recursive: true, force: true }); }
const passed = results.filter(r => r.ok).length;
const report = { schema: 'fiber-continuity-migration-v1', at: new Date().toISOString(), app: pkg.version, runtime: pkg.dependencies['@nervosnetwork/fiber-js'], sourceFingerprint: sourceFingerprint(),
  scope: 'two isolated Chromium profiles, stopped zero-channel node', chainRpc: live ? 'public CKB Testnet' : 'local stand-in', runs, passed, verdict: passed === runs ? 'passed' : 'failed', fundedChannelRecoveryVerified: false, results };
mkdirSync('evidence/runs', { recursive: true }); writeFileSync(`evidence/runs/migration-${live ? 'live' : 'local'}.json`, JSON.stringify(report, null, 2) + '\n');
console.log(`\n${passed}/${runs} migrations passed (${report.chainRpc})`); if (passed !== runs) process.exitCode = 1;
