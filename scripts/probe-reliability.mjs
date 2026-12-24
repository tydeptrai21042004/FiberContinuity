// Real-world condition probes for FiberContinuity wallet sync.
// Run with: npm run test:reliability. Uses the project's fixture server and the real application code.
import {chromium} from 'playwright';
import {startSyncTestServer} from './sync-test-server.mjs';
import {handleRelay,memoryStore} from '../server/syncRelay.mjs';
import {randomBytes,createHash} from 'node:crypto';
const results=[];const rec=(id,ok,detail)=>{results.push({id,ok,detail});console.log(`${ok?'PASS':'FAIL'} ${id} — ${detail}`);};
const browser=await chromium.launch({headless:true,...(process.env.FC_CHROMIUM_EXECUTABLE?{executablePath:process.env.FC_CHROMIUM_EXECUTABLE}:{})});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const T=(p,n)=>p.locator(`[data-el="${n}"]`),A=(p,n)=>p.locator(`[data-act="${n}"]`);
const has=(p,n,v,t=12000)=>p.waitForFunction(({n,v})=>document.querySelector(`[data-el="${n}"]`)?.textContent?.includes(v),{n,v},{timeout:t}).then(()=>true,()=>false);
async function dev(server,{skew=0,initial}={}){const c=await browser.newContext();
  if(skew)await c.addInitScript(s=>{const R=Date,n=R.now.bind(R);class D extends R{constructor(...a){a.length?super(...a):super(n()+s);}static now(){return n()+s;}}globalThis.Date=D;},skew);
  if(initial)await c.addInitScript(initial);
  const p=await c.newPage();await p.goto(server.url);return p;}
async function link(a,label){await T(a,'name').fill(label);await A(a,'pair').click();const ok=await has(a,'notice','Private link ready',6000);if(!ok)return null;
  return a.locator('.fw-link').filter({hasText:label}).locator('input').inputValue();}
async function join(p,l){await T(p,'invite').fill(l);await A(p,'join').click();return has(p,'role','Companion',5000);}
async function primary(server,o){const a=await dev(server,o);await A(a,'sample').click();await has(a,'balance','CKB',4000);return a;}
async function probe(name,fn){const server=await startSyncTestServer({compiled:process.env.FC_SYNC_COMPILED});try{await fn(server);}catch(e){rec(name,false,'probe error: '+e.message.split('\n')[0]);}finally{for(const c of browser.contexts())await c.close();await server.close();}}

// 1. control
await probe('P0 control',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s);await join(b,l);rec('P0 control: clocks agree',await has(b,'balance','CKB',5000),'balance shown on companion');});
// 2. companion clock wrong
for(const sk of [-20,20,-60,90])await probe('P1 skew '+sk,async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s,{skew:sk*1000});const j=await join(b,l);const ok=j&&await has(b,'connection','Synced',9000)&&await has(b,'balance','CKB',4000);
  rec(`P1 companion clock ${sk>0?'+':''}${sk}s`,ok,`joined=${j}, connection="${await T(b,'connection').textContent()}", balance="${await T(b,'balance').textContent()}", notice="${await T(b,'notice').textContent()}"`);});
// 3. source clock slow
await probe('P2',async s=>{const a=await primary(s,{skew:-45000});const l=await link(a,'x');rec('P2 source clock -45s can create a link',!!l,`notice="${await T(a,'notice').textContent()}"`);});
// 4. source reload: protected links continue, unprotected links are revoked instead of being orphaned
const PASS='synthetic source phrase';
await probe('P3',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s);await join(b,l);
  await a.locator('summary',{hasText:'Keep my links'}).click();await T(a,'sourcePass').fill(PASS);await A(a,'protect-links').click();await has(a,'notice','Links protected',9000);
  const raw=await a.evaluate(()=>localStorage.getItem('fc.sync.encrypted-source.v1'));const leaks=[PASS,...new URL(l).hash.slice(9).split('.')].some(x=>raw.includes(x));
  await a.reload();await T(a,'sourcePass').fill('wrong passphrase!');await A(a,'restore').click();const refused=await has(a,'notice','Could not unlock',9000);
  await T(a,'sourcePass').fill(PASS);await A(a,'restore').click();const back=await has(a,'deviceCount','1 shared',9000);s.setBalance('321.00000000');await A(a,'refresh').click();const flows=await has(b,'balance','321.00000000',9000);
  await A(a,'revoke-all').click();const revoked=await has(b,'role','Primary',9000);
  rec('P3 source page reload keeps the link',back&&flows&&revoked&&refused&&!leaks,`wrong passphrase refused=${refused}, link restored=${back}, new balance reaches companion=${flows}, still revocable=${revoked}, secrets in storage=${leaks}`);});
await probe('P3b',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s);await join(b,l);const t=Date.now();await a.reload();const gone=await has(b,'role','Primary',9000);rec('P3b unprotected links are revoked on reload, not orphaned',gone,`companion disconnected after ${Date.now()-t}ms`);});
await probe('P3c',async s=>{const c=await browser.newContext();const open=async()=>{const p=await c.newPage();await p.goto(s.url);return p;};const a=await open();await A(a,'sample').click();await has(a,'balance','CKB');await link(a,'x');await a.locator('summary',{hasText:'Keep my links'}).click();await T(a,'sourcePass').fill(PASS);await A(a,'protect-links').click();await has(a,'notice','Links protected',9000);
  const second=await open();await T(second,'sourcePass').fill(PASS);await A(second,'restore').click();const ok=await has(second,'notice','another tab',9000);rec('P3c a second tab cannot take over live links',ok,`notice="${await T(second,'notice').textContent()}"`);});
// 5. background throttling (timer clamp of 60 s that Chromium applies to long-hidden tabs, emulated)
await probe('P4',async s=>{const a=await dev(s,{initial:()=>{const n=window.setInterval.bind(window);let t0=null;const st=Date.now;window.__hide=(clampOnly)=>{t0=st();if(clampOnly)return;Object.defineProperty(document,'hidden',{get:()=>true});Object.defineProperty(document,'visibilityState',{get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));};window.setInterval=(f,ms)=>{let last=0;return n(()=>{if(t0===null||st()-last>=60000){last=st();f();}},ms);};}});
  await A(a,'sample').click();await has(a,'balance','CKB');const l=await link(a,'x'),b=await dev(s);await join(b,l);await a.evaluate(()=>window.__hide());let bad=0,N=120;const seen=new Set();for(let i=0;i<N;i++){await sleep(1000);const c=await T(b,'connection').textContent();seen.add(c);if((await T(b,'balance').textContent())==='—')bad++;}
  rec('P4 source tab in background (emulated 60s timer clamp)',bad/N<0.1&&seen.has('Source in background'),`balance hidden for ${bad}/${N} s; states shown: ${[...seen].join(', ')}`);});
// 6. latency
await probe('P5',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s);await join(b,l);const d=[];for(let i=0;i<8;i++){const v=`${200+i}.00000000`;await sleep(700*i%4000);s.setBalance(v);await A(a,'refresh').click();const t=Date.now();if(await has(b,'balance',v,20000))d.push(Date.now()-t);}
  d.sort((x,y)=>x-y);rec('P5 change visible on companion within 5 s',d.length===8&&d.at(-1)<=5000,`n=${d.length}, median=${d[Math.floor(d.length/2)]}ms, max=${d.at(-1)}ms (loopback, manual refresh; live adds up to 15 s observation interval)`);});
// 7. outage
await probe('P6',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s);await join(b,l);s.setOnline(false);await sleep(20000);const hid=(await T(b,'balance').textContent())==='—';s.setOnline(true);const t=Date.now();const ok=await has(b,'connection','Synced',45000);rec('P6 recovers from a 20 s relay outage',ok&&hid,`stale balance hidden=${hid}, back in sync after ${Date.now()-t}ms`);});
// 8. global quota
{const st=memoryStore();const r=n=>randomBytes(n).toString('hex');const mk=client=>handleRelay({action:'create',id:r(16),token:r(32),readHash:createHash('sha256').update(r(32)).digest('hex')},st,{client});
 while(Date.now()%60000>50000)await sleep(500);
 let ok=0;for(let i=0;i<120;i++)if((await mk('198.51.100.7')).status===201)ok++;const v=await mk('203.0.113.9');rec('P7 one client cannot block pairing for everyone',v.status===201&&ok<=12,`caller A got ${ok} of 120 links, the next user gets HTTP ${v.status}`);}
// 9. four links + revoke speed
await probe('P8',async s=>{const a=await primary(s),ls=[];for(const n of ['d1','d2','d3','d4'])ls.push(await link(a,n));const ps=[];for(const l of ls){const p=await dev(s);await join(p,l);ps.push(p);}const t=Date.now();await A(a,'revoke-all').click();const ok=(await Promise.all(ps.map(p=>has(p,'role','Primary',9000)))).every(Boolean);rec('P8 revoke-all clears 4 companions',ok,`all cleared in ${Date.now()-t}ms`);});
// 10. network switch while a request hangs
await probe('P9',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s);await join(b,l);let hang=true;await b.route('**/api/sync',r=>hang?undefined:r.continue());await sleep(3500);hang=false;const n=s.requests().filter(x=>x.action==='read').length;const t=Date.now();await b.evaluate(()=>window.dispatchEvent(new Event('online')));while(Date.now()-t<9000&&s.requests().filter(x=>x.action==='read').length===n)await sleep(50);const ms=Date.now()-t;rec('P9 Wi-Fi/4G switch: a hanging request is replaced at once',ms<1500,`next successful request after ${ms}ms (was up to 9 s)`);});
// 11. remembered companion on a device with a wrong clock
await probe('P10',async s=>{const a=await primary(s),l=await link(a,'x'),b=await dev(s,{skew:3*3600e3});const j=await join(b,l);await b.locator('summary',{hasText:'Remember this companion'}).click();await T(b,'bookmarkPass').fill(PASS);await A(b,'remember').click();const saved=await has(b,'notice','saved locally',9000);await b.reload();await T(b,'bookmarkPass').fill(PASS);await A(b,'resume').click();const ok=await has(b,'connection','Synced',9000);rec('P10 remembered companion works with a clock 3 h off',j&&saved&&ok,`joined=${j}, saved=${saved}, resumed=${ok}`);});
await browser.close();const f=results.filter(r=>!r.ok).length;console.log(`\n${results.length-f} passed, ${f} failed`);process.exitCode=f?1:0;
