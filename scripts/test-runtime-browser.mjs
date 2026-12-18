// Local production-build verification. Uses the real Testnet RPC and actual
// Fiber WASM, never a mocked network. Only a freshly generated zero-channel
// profile is used by the UI's existing disposable full-cycle button.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { sourceFingerprint } from './source-fingerprint.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import pkg from '../package.json' with { type: 'json' };

const url = 'http://127.0.0.1:4189';
const report = { runtime: pkg.dependencies['@nervosnetwork/fiber-js'],
  sourceFingerprint:sourceFingerprint(), scope:'local-production-preview-disposable-testnet',
  startedAt:new Date().toISOString(), verdict:'incomplete', checks:null, negativeChecks:null,
  failure:null };
let server, browser;
try {
  server = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4189','--strictPort'],{stdio:'inherit'});
  let ready = false;
  for(let i=0;i<40;i++){
    if(server.exitCode !== null) throw Error('PREVIEW_START_FAILED');
    try { if ((await fetch(url)).ok) { ready=true; break; } } catch {}
    await delay(250);
  }
  if(!ready) throw Error('PREVIEW_START_FAILED');
  browser = await chromium.launch({headless:true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? {executablePath:process.env.FC_CHROMIUM_EXECUTABLE} : {}), ...(process.env.FC_BROWSER_PROXY ? {proxy:{server:process.env.FC_BROWSER_PROXY,bypass:"127.0.0.1,localhost"}} : {})});
  for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
    const context = await browser.newContext({viewport});
    const page = await context.newPage();
    await page.goto(url);
    await page.getByText('Wallet & devices',{exact:true}).first().waitFor();
    if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)) throw Error('WALLET_LAYOUT_OVERFLOW');
    await context.close();
  }
  report.walletResponsive = true;
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole('button',{name:/Real Fiber testnet/i}).click();
  const fingerprint = (await page.getByTestId('hosted-build-fingerprint').textContent())?.trim();
  if(fingerprint!==report.sourceFingerprint) throw Error('BUILD_OUTDATED');
  await page.getByTestId('run-hosted-full-cycle').click();
  await page.getByTestId('hosted-smoke-result').waitFor({state:'visible',timeout:200000});
  const result=JSON.parse(await page.getByTestId('hosted-smoke-result').innerText());
  report.checks=result.checks; report.negativeChecks=result.negativeChecks;
  report.browserFailurePhase=result.failurePhase??null;
  report.browserFailureCategory=result.failureCategory??null;
  const positive=['browserReady','testnetVerified','actualWasmNodeStarted','zeroChannelsObserved','workersStopped','encryptedColdBackup','archiveRoundtrip','stoppedDatabaseReadback','disposableProfileDeleted','wholeProfileRestored','zeroChannelRestartVerified'];
  const negative=['wrongPasswordRejected','tamperedArchiveRejected','occupiedRestoreRejected','interruptedRestartBlocked'];
  if(!positive.every(k=>result.checks?.[k]===true)||!negative.every(k=>result.negativeChecks?.[k]===true)||result.checks?.fundedChannelRecoveryVerified!==false) throw Error('REAL_TESTNET_INCOMPLETE');
  report.verdict='passed';
} catch(error) {
  // Do not persist raw browser errors, URLs or secrets.
  report.failure=['PREVIEW_START_FAILED','BUILD_OUTDATED','WALLET_LAYOUT_OVERFLOW','REAL_TESTNET_INCOMPLETE'].includes(error?.message)?error.message:'LOCAL_BROWSER_UNAVAILABLE_OR_FAILED';
  console.error(report.failure);
  process.exitCode=1;
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
  report.completedAt=new Date().toISOString();
  await mkdir('evidence/runs',{recursive:true});
  await writeFile('evidence/runs/week1-local-browser.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
