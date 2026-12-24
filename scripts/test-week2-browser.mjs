import {chromium,webkit} from 'playwright';
const engine=process.env.FC_BROWSER==='webkit'?webkit:chromium;
import assert from 'node:assert/strict';
import {startSyncTestServer} from './sync-test-server.mjs';
const server=await startSyncTestServer({compiled:process.env.FC_SYNC_COMPILED});
let browser;
const check=label=>console.log('PASS: '+label);
try{
  browser=await engine.launch({headless:true,...(process.env.FC_CHROMIUM_EXECUTABLE?{executablePath:process.env.FC_CHROMIUM_EXECUTABLE}:{})});
  const ctx=await browser.newContext({viewport:{width:1280,height:900}}), mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const a=await ctx.newPage(),b=await mobile.newPage();const errors=[],external=[];
  for(const page of [a,b]){page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(!req.url().startsWith(server.url)&&!req.url().startsWith('blob:'+server.url))external.push(req.url());});}
  const el=(page,name)=>page.locator('[data-el="'+name+'"]'),act=(page,name)=>page.locator('[data-act="'+name+'"]');
  const contains=async(page,name,value)=>page.waitForFunction(({name,value})=>document.querySelector('[data-el="'+name+'"]')?.textContent?.includes(value),{name,value},{timeout:30000});
  await a.goto(server.url);await act(a,'sample').click();await contains(a,'balance','125.00000000');
  const create=async(label)=>{await el(a,'name').fill(label);await act(a,'pair').click();await contains(a,'notice','Private link ready');return a.locator('.fw-link').filter({hasText:label});};
  const phone=await create('Phone');await phone.getByRole('button',{name:'Show QR'}).click();const canvas=phone.locator('canvas');assert(await canvas.isVisible());assert(await canvas.evaluate(c=>c.width>100&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v===0)));await phone.getByRole('button',{name:'Hide QR'}).click();assert(await canvas.isHidden());assert.equal(await canvas.evaluate(c=>c.width),0);check('local private QR rendered and cleared');
  await phone.getByRole('button',{name:'Show link'}).click();const link=await phone.getByRole('textbox',{name:'Private link for Phone'}).inputValue();
  await b.goto(server.url);await el(b,'invite').fill(link.replace(server.url,'https://foreign.example'));const before=server.requests().length;await act(b,'join').click();await contains(b,'notice','this wallet site');assert.equal(server.requests().slice(before).filter(x=>x.action==='read').length,0);check('foreign pairing origin rejected without relay request');
  await b.goto(link);await b.waitForFunction(()=>!location.hash.includes('fc-sync'));assert(!b.url().includes('#fc-sync'));await act(b,'join').click();await contains(b,'balance','125.00000000');assert(await act(b,'real-testnet').isDisabled());check('mobile private pairing and read-only controls');
  const password='test-only local phrase';
  await b.locator('summary',{hasText:'Remember this companion'}).click();await el(b,'bookmarkPass').fill(password);await act(b,'remember').click();await contains(b,'notice','Encrypted read-only link saved');
  const raw=await b.evaluate(()=>localStorage.getItem('fc.sync.encrypted-companion.v1'));assert(raw&&!raw.includes(password)&&new URL(link).hash.slice(9).split('.').every(secret=>!raw.includes(secret)));assert.equal(await el(b,'bookmarkPass').inputValue(),'');check('opt-in encrypted bookmark, cleared passphrase');
  await b.reload();assert(await el(b,'bookmarkPass').isVisible(),'Unlock field must be open for a returning companion');await el(b,'bookmarkPass').fill('incorrect password');await act(b,'resume').click();await contains(b,'notice','Could not unlock');await contains(b,'role','Primary');check('wrong passphrase after reload blocked');
  await el(b,'bookmarkPass').fill(password);await act(b,'resume').click();await contains(b,'role','Companion');await contains(b,'balance','125.00000000');check('companion reconnect after reload with passphrase');
  await create('Tablet');await create('Laptop');await create('Spare');assert(await act(a,'pair').isDisabled());await contains(a,'deviceCount','4 shared links');check('four link cap enforced');
  server.setOnline(false);await act(a,'revoke-all').click();await contains(a,'notice','could not be revoked');await contains(a,'deviceCount','4 shared links');check('failed bulk revocation keeps credentials for retry');
  server.setOnline(true);await act(a,'revoke-all').click();await contains(a,'notice','All links revoked');await contains(a,'deviceCount','0 shared links');await contains(b,'role','Primary');assert.equal(await b.evaluate(()=>localStorage.getItem('fc.sync.encrypted-companion.v1')),null);assert.equal(await el(b,'balance').textContent(),'—');check('successful bulk revocation clears companion bookmark and view');
  const expiring=await create('Expiring');await expiring.getByRole('button',{name:'Show link'}).click();
  const expiringLink=await expiring.getByRole('textbox',{name:'Private link for Expiring'}).inputValue();
  await b.goto(expiringLink);await b.waitForFunction(()=>!location.hash.includes('fc-sync'));await act(b,'join').click();await contains(b,'role','Companion');
  server.setReadStatus(429);await contains(b,'connection','Offline');assert(await act(b,'retry').isDisabled());
  const count=server.requests().filter(x=>x.action==='read').length;await b.waitForTimeout(3200);assert.equal(server.requests().filter(x=>x.action==='read').length,count);check('rate-limited companion pauses polling and manual retry');
  server.setReadStatus(0);server.advanceTime(1800001);await contains(a,'deviceCount','0 shared links');
  // The companion is still respecting the 429 delay. Advance its local clock
  // so the fixed 30 minute invitation expires without waiting in real time.
  await b.clock.install();await b.clock.fastForward(1800001);await contains(b,'role','Primary');assert.equal(await el(b,'balance').textContent(),'—');check('expired link pruned on source and companion');
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));check('no external QR requests, runtime errors or mobile overflow');
}finally{await browser?.close();await server.close();}
