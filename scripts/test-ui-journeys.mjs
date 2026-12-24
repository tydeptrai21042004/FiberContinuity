#!/usr/bin/env node
/** What a person sees at each moment, on a phone and a laptop. Production bundle, mock balance, real relay code. */
import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { handleRelay, memoryStore } from '../server/syncRelay.mjs';
const store = memoryStore(), server = await preview({ preview: { port: 0, host: '127.0.0.1' } }), url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ headless: true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? { executablePath: process.env.FC_CHROMIUM_EXECUTABLE } : {}) });
let balance = '10000.00000000', health = { status: 200, json: { ok: true, relay: 'ok' } }; const errors = [], pass = m => console.log('PASS ' + m);
async function open(width, height, share = false) {
  const p = await (await browser.newContext({ viewport: { width, height } })).newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(on => { Object.defineProperty(navigator, 'share', { configurable: true, value: on ? async d => { window.__shared = d; } : undefined }); }, share);
  await p.route('**/api/wallet-observe', r => r.fulfill({ json: { address: r.request().postDataJSON().address, network: 'ckb_testnet', synced: true, complete: true, capacityCKB: balance, at: new Date().toISOString(), now: Date.now() } }));
  await p.route('**/api/health', r => r.fulfill(health)); await p.route('**/api/sync', async r => { const x = await handleRelay(r.request().postDataJSON(), store); return r.fulfill({ status: x.status, json: x.body }); });
  return p;
}
const T = (p, n) => p.locator(`[data-el="${n}"]`), A = (p, n) => p.locator(`[data-act="${n}"]`), has = (p, n, v, timeout = 12_000) => p.waitForFunction(([n, v]) => document.querySelector(`[data-el="${n}"]`)?.textContent.includes(v), [n, v], { timeout });
const inView = l => l.evaluate(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; });
const fits = async (p, where) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Sideways scrolling: ' + where);
/** WCAG contrast of every visible, enabled text against its nearest solid background. */
const contrast = p => p.evaluate(() => {
  const lum = c => { const v = c.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, rgb = s => (s.match(/[\d.]+/g) || []).map(Number), out = [];
  for (const e of document.querySelectorAll('.fw-page *')) {
    if (!e.checkVisibility() || e.closest('.fw-hero') || e.closest('button:disabled,input:disabled') || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
    let b = e, bg; while (b && !(bg = rgb(getComputedStyle(b).backgroundColor), bg.length === 3)) b = b.parentElement; if (!b) bg = [8, 16, 12];
    const s = getComputedStyle(e), a = lum(rgb(s.color).slice(0, 3)), c = lum(bg), ratio = (Math.max(a, c) + .05) / (Math.min(a, c) + .05), large = parseFloat(s.fontSize) >= 24;
    if (ratio < (large ? 3 : 4.5)) out.push(`${e.textContent.trim().slice(0, 30)} ${ratio.toFixed(1)}`);
  } return out; });
try {
  const laptop = await open(1280, 800), phone = await open(390, 844, true);
  await laptop.goto(url); await A(laptop, 'sample').click(); await has(laptop, 'balance', '10,000.00000000 CKB'); await A(laptop, 'pair').click(); await has(laptop, 'notice', 'Private link ready');
  const row = laptop.locator('.fw-link'); await row.getByText('Not opened yet').waitFor(); assert(await inView(T(laptop, 'notice')), 'Result message is off screen'); pass('laptop: result of creating a link is on screen; link says "Not opened yet"');
  const link = await row.locator('input').inputValue(); await phone.goto(link); await T(phone, 'joinTitle').getByText('Connect this device?').waitFor();
  assert(await inView(A(phone, 'join')), 'Connect button needs scrolling'); for (const n of ['watch', 'pair', 'invite']) assert(await (n === 'invite' ? T(phone, n) : A(phone, n)).isHidden(), n + ' distracts from the invitation'); assert.deepEqual(await contrast(phone), []); await fits(phone, 'invitation'); pass('phone: a scanned link opens one question, no scrolling needed');
  await A(phone, 'decline').click(); assert(await A(phone, 'watch').isVisible()); assert.equal(await T(phone, 'invite').inputValue(), ''); pass('phone: "Not now" discards the link');
  await phone.goto('about:blank'); await phone.goto(link); await A(phone, 'join').focus(); await phone.keyboard.press('Enter'); await has(phone, 'connection', 'Synced'); await has(phone, 'balance', '10,000');
  assert.equal(await phone.evaluate(() => [...document.querySelectorAll('.fw-page button:disabled, .fw-page input:disabled')].filter(e => e.checkVisibility()).length), 0, 'Connected phone shows dead controls'); assert(await inView(T(phone, 'balance'))); assert.deepEqual(await contrast(phone), []); await fits(phone, 'companion'); pass('phone: connected by keyboard; no disabled controls, readable contrast');
  await row.getByText('Viewing now').waitFor(); await has(laptop, 'deviceCount', '1 viewing now'); pass('laptop: sees that the phone is viewing');
  balance = '10250.50000000'; await A(laptop, 'refresh').click(); await has(laptop, 'changes', '+250.5 CKB'); await has(phone, 'changes', '+250.5 CKB'); balance = '9250.50000000'; await A(laptop, 'refresh').click(); await has(phone, 'changes', '−1,000 CKB'); assert.equal(await T(phone, 'changes').locator('li').count(), 2); pass('both list balance changes: +250.5, −1,000');
  await phone.locator('summary', { hasText: 'Remember this companion' }).click(); await T(phone, 'bookmarkPass').fill('a local passphrase'); await A(phone, 'remember').click(); await has(phone, 'notice', 'saved locally'); await phone.reload(); assert(await T(phone, 'bookmarkPass').isVisible() && await A(phone, 'resume').evaluate(e => e.getBoundingClientRect().top < innerHeight * 1.2), 'Unlock is far away after a reload');
  await row.getByText(/Last viewed/).waitFor({ timeout: 40_000 }); pass('laptop: shows "Last viewed" after the phone leaves; phone finds unlock near the top');
  await T(phone, 'bookmarkPass').fill('a local passphrase'); await A(phone, 'resume').click(); await has(phone, 'connection', 'Synced'); await row.getByRole('button', { name: 'Revoke' }).click(); await has(phone, 'role', 'Primary'); assert(await A(phone, 'watch').isVisible()); pass('phone: returns to the start page after revoke');
  await A(phone, 'sample').click(); await has(phone, 'balance', 'CKB'); await A(phone, 'pair').click(); await phone.getByRole('button', { name: 'Send…' }).click(); assert.match(await phone.evaluate(() => window.__shared.url), /#fc-sync=/); assert.equal(await laptop.getByRole('button', { name: 'Send…' }).count(), 0); pass('phone: system share sheet offered only where it exists');
  health = { status: 503, json: { ok: false, relay: 'RELAY_NOT_CONFIGURED' } }; const down = await open(390, 844); await down.goto(url); await T(down, 'health').getByText('RELAY_NOT_CONFIGURED').waitFor(); health = { status: 404, body: 'x' }; const old = await open(390, 844); await old.goto(url); await old.waitForTimeout(500); assert(await T(old, 'health').isHidden()); pass('outage is announced before someone tries to pair; an unknown answer is not reported as an outage');
  for (const w of [320, 360, 768, 1024, 1440]) { const p = await open(w, 800); await p.goto(url); await A(p, 'sample').click(); await has(p, 'balance', 'CKB'); await fits(p, 'start ' + w); assert.deepEqual(await contrast(p), [], 'contrast at ' + w); await p.context().close(); } pass('no sideways scrolling and readable contrast from 320 to 1440 px');
  assert.deepEqual(errors, []); pass('no script errors');
} finally { await browser.close(); await server.close(); }
