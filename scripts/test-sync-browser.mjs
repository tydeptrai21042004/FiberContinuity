import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startSyncTestServer} from './sync-test-server.mjs';
const server=await startSyncTestServer({compiled:process.env.FC_SYNC_COMPILED});
const browser=await chromium.launch({headless:true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? {executablePath:process.env.FC_CHROMIUM_EXECUTABLE} : {})});
const check=(label)=>console.log(`PASS: ${label}`);
try{
  const desktop=await browser.newContext({viewport:{width:1280,height:900}});const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const third=await browser.newContext({viewport:{width:768,height:900}});
  const a=await desktop.newPage(),b=await mobile.newPage(),c=await third.newPage();const errors=[];for(const page of [a,b,c])page.on('pageerror',e=>errors.push(e.message));
  const el=(page,name)=>page.locator(`[data-el="${name}"]`);
  const act=(page,name)=>page.locator(`[data-act="${name}"]`);
  const contains=async(page,name,value,timeout=20000)=>page.waitForFunction(({name,value})=>document.querySelector(`[data-el="${name}"]`)?.textContent?.includes(value),{name,value},{timeout});
  await a.goto(server.url);await act(a,'sample').click();await contains(a,'balance','125.00000000');check('source wallet observation (RPC fixture)');
  await el(a,'name').fill('Phone');await act(a,'pair').click();await contains(a,'notice','Private link ready');await a.getByRole('button',{name:'Show link',exact:true}).click();const link=await a.getByRole('textbox',{name:'Private link for Phone'}).inputValue();assert(link.includes('#fc-sync='));check('private link creation');
  await b.goto(link);await act(b,'join').waitFor();assert(!b.url().includes('#fc-sync'));await act(b,'join').click();await contains(b,'balance','125.00000000');await contains(b,'role','Companion');assert(await act(b,'pair').isDisabled());assert(await act(b,'real-testnet').isDisabled());check('mobile pairing and read-only companion');
  await el(a,'name').fill('Tablet');await act(a,'pair').click();await contains(a,'notice','Private link ready');await a.getByRole('button',{name:'Show link',exact:true}).click();const second=await a.getByRole('textbox',{name:'Private link for Tablet'}).inputValue();await c.goto(second);await act(c,'join').click();await contains(c,'balance','125.00000000');check('independent third-device link');
  server.setBalance('123.45678901');await act(a,'sample').click();await contains(a,'balance','123.45678901');await contains(b,'balance','123.45678901');await contains(c,'balance','123.45678901');check('live update across isolated contexts');
  server.setOnline(false);await contains(b,'connection','Offline');assert.equal(await el(b,'balance').textContent(),'—');server.setOnline(true);await contains(b,'connection','Synced');await contains(b,'balance','123.45678901');check('offline and automatic reconnect');
  await a.locator('.fw-link').filter({hasText:'Phone'}).getByRole('button',{name:'Revoke'}).click();await contains(b,'notice','expired or revoked');await contains(b,'role','Primary');assert.equal(await el(b,'balance').textContent(),'—');await contains(c,'connection','Synced');check('selective revocation and cleared companion view');
  for(const page of [a,b,c])assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));check('desktop and mobile no horizontal overflow');
  assert.deepEqual(errors,[]);check('no browser runtime errors');
  assert(server.requests().filter(r=>r.action==='publish').every(r=>!JSON.stringify(r.body).includes('123.45678901')&&!JSON.stringify(r.body).includes('125.00000000')));check('no plaintext balance sent to relay');
}finally{await browser.close();await server.close();}
