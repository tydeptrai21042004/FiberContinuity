// Every local check in one report. Needs Chromium and a disposable Redis on 127.0.0.1 (FC_REDIS_PORT).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import pkg from '../package.json' with { type: 'json' };
import { sourceFingerprint } from './source-fingerprint.mjs';
const steps = ['runtime:verify', 'check', 'test:hosted-api', 'test:relay', 'test:week1', 'test:sync:browser', 'test:week2:browser', 'test:week2:redis', 'build', 'sdk:test', 'test:quickstart', 'test:chaos', 'test:wallet-browser', 'test:ui', 'test:runtime:package-browser', 'test:production-stack', 'test:reliability', 'test:migration'];
const report = { schema: 'fiber-continuity-verify-all-v1', app: pkg.version, node: process.version, sourceFingerprint: sourceFingerprint(), at: new Date().toISOString(),
  scope: 'local: synthetic balances, local Redis, CKB RPC stand-in, real Fiber WASM. Not covered: live site, physical phones, funded channels.', steps: [] };
for (const step of steps) { const t = Date.now(), r = spawnSync('npm', ['run', step], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 900_000, maxBuffer: 1e8 }), ok = r.status === 0; report.steps.push({ step, ok, ms: Date.now() - t }); console.log(`${ok ? 'PASS' : 'FAIL'} ${step} (${((Date.now() - t) / 1000).toFixed(1)} s)`); if (!ok) console.log((r.stdout + r.stderr).slice(-3000)); }
report.verdict = report.steps.every(s => s.ok) ? 'passed' : 'failed'; mkdirSync('evidence/runs', { recursive: true }); writeFileSync('evidence/runs/verify-all.json', JSON.stringify(report, null, 2) + '\n');
console.log('Verdict: ' + report.verdict); if (report.verdict !== 'passed') process.exitCode = 1;
