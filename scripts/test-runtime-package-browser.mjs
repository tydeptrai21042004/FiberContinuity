// Source-level browser smoke of the actual pinned npm package, deliberately
// before a Testnet node start. No RPC mock, channel, keys persisted or DB write.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import pkg from '../package.json' with { type: 'json' };

const server=await createServer({server:{host:'127.0.0.1',port:4190,strictPort:true}});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({headless:true,...(process.env.FC_CHROMIUM_EXECUTABLE?{executablePath:process.env.FC_CHROMIUM_EXECUTABLE}:{})});
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:4190');
  const result=await page.evaluate(async()=>{
    const {ManagedFiberTestnetHost,PINNED_FIBER_VERSION}=await import('/src/adapters/ManagedFiberTestnetHost.ts');
    const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    const host=await ManagedFiberTestnetHost.create({
      prefix:'fc-testnet-v0101-'+crypto.randomUUID(),fiberKeyHex:hex(),ckbKeyHex:hex(),ckbRpcUrl:'https://testnet.ckbapp.dev/'
    });
    return {version:PINNED_FIBER_VERSION,network:host.network,running:host.running,storageKnown:host.storageKnown,
      isolated:crossOriginIsolated,configFingerprint:host.networkIdentity.split(':').at(-1)};
  });
  assert.equal(result.version,pkg.dependencies['@nervosnetwork/fiber-js']);
  assert.equal(result.network,'testnet');assert.equal(result.running,false);assert.equal(result.storageKnown,false);assert.equal(result.isolated,true);
  assert.match(result.configFingerprint,/^[a-f0-9]{64}$/);
  console.log('PASS: real npm runtime import, Testnet config conversion, worker construction and pre-start stop in Chromium (no node start or recovery).');
} finally {await browser?.close();await server.close();}
