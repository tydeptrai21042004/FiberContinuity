// Actual production React bundle, fixture HTTP only. No keys, real nodes or RPC.
import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { sourceFingerprint } from './source-fingerprint.mjs';
import settings from '../public-testnet-config.json' with {type:'json'};
const url='http://127.0.0.1:4193';
let server,browser;
const pass=label=>console.log('PASS: '+label);
try {
  server=await preview({preview:{host:'127.0.0.1',port:4193,strictPort:true}});
  browser=await chromium.launch({headless:true,...(process.env.FC_CHROMIUM_EXECUTABLE?{executablePath:process.env.FC_CHROMIUM_EXECUTABLE}:{})});
  for(const width of [320,390,768,1280]) {
    const ctx=await browser.newContext({viewport:{width,height:900}});
    try {
      const errors=[]; const page=await ctx.newPage();
      page.on('pageerror',e=>errors.push(e.message));
      let mode='fresh',requests=0;
      await page.route('**/*',async route=>{
        const request=route.request(), target=new URL(request.url());
        if(target.origin!==url)return route.abort();
        if(target.pathname==='/api/wallet-observe'){
          requests++;
          assert.equal(request.method(),'POST');
          assert.deepEqual(request.postDataJSON(),{address:settings.watchedAddress});
          if(mode==='offline')return route.fulfill({status:503,json:{error:'Fixture offline'}});
          return route.fulfill({json:{address:settings.watchedAddress,network:'ckb_testnet',synced:true,
            complete:mode!=='partial',capacityCKB:'125.00000000',
            at:mode==='stale'?new Date(Date.now()-120000).toISOString():new Date().toISOString()}});
        }
        if(target.pathname.startsWith('/api/'))return route.fulfill({status:503,json:{error:'Fixture API disabled'}});
        return route.continue();
      });
      const el=name=>page.locator('[data-el="'+name+'"]');
      const click=name=>page.locator('[data-act="'+name+'"]').click();
      const contains=async(name,value)=>page.waitForFunction(({name,value})=>document.querySelector('[data-el="'+name+'"]')?.textContent?.includes(value),{name,value});
      await page.goto(url);
      await page.getByRole('heading',{name:'Your wallet, everywhere.'}).waitFor();
      assert(await page.evaluate(()=>crossOriginIsolated && isSecureContext));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Initial overflow at '+width);
      assert(await page.getByRole('button',{name:'Refresh observation'}).isDisabled());
      await page.getByLabel('Public Testnet address').fill('ckb1invalid');
      await page.getByLabel('Public Testnet address').press('Enter');
      await contains('notice','lowercase full CKB Testnet address');
      assert.equal(requests,0);
      await click('sample');await contains('balance','125.00000000');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Observation overflow at '+width);
      pass(width+'px responsive wallet, keyboard validation and observation');
      if(width===390){
        for(const m of ['partial','stale','offline']){
          mode=m;await click('refresh');await contains('balance','—');
          await contains('balanceState','unavailable');
          pass('mobile '+m+' observation hidden');
          mode='fresh';await click('refresh');await contains('balance','125.00000000');
          pass('mobile refresh recovers after '+m);
        }
        await page.getByRole('button',{name:/Real Fiber testnet/i}).click();
        assert.equal((await page.getByTestId('hosted-build-fingerprint').textContent())?.trim(),sourceFingerprint());
        pass('production recovery lab fingerprint equals checkout');
      }
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
} finally {
  await browser?.close();
  if(server)await new Promise((resolve,reject)=>server.httpServer.close(err=>err?reject(err):resolve()));
}
