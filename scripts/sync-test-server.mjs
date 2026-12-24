/** Local test harness for the actual wallet UI, protocol and relay handler.
 * No production fallback or real network claims: balance responses are fixtures. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { handleRelay, memoryStore } from '../server/syncRelay.mjs';
import settings from '../public-testnet-config.json' with {type:'json'};
export async function startSyncTestServer({compiled,port=0}={}) {
  let offset=0,readStatus=0;const store=memoryStore(()=>Date.now()+offset);let balance='125.00000000';let online=true;let requests=[];
  const node={id:'fixture-testnet-node',capturedAt:new Date().toISOString(),running:true,channels:0,payments:null,invoices:null};
  const server=createServer(async(req,res)=>{
    const send=(status,body,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});res.end(type==='application/json'?JSON.stringify(body):body);};
    try{
      const path=new URL(req.url,'http://localhost').pathname;
      if(path==='/api/sync'||path==='/api/wallet-observe'){
        if(req.method!=='POST')return send(405,{error:'POST required'});let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>32768)return send(413,{error:'too large'});}const input=JSON.parse(raw);
        if(path==='/api/sync'){requests.push({action:input.action,body:input});if(!online)return send(503,{error:'Fixture relay offline'});if(readStatus&&input.action==='read')return send(readStatus,{error:'Fixture read failure'});const r=await handleRelay(input,store);return send(r.status,r.body);}
        if(input.address!==settings.watchedAddress)return send(400,{error:'Invalid fixture address'});
        return send(200,{address:input.address,network:'ckb_testnet',synced:true,complete:true,capacityCKB:balance,at:new Date().toISOString(),now:Date.now()});
      }
      if(path==='/')return send(200,`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Wallet browser fixture</title><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/wallet.css"></head><body><div style="max-width:1100px;margin:12px auto;padding:10px;color:#f4cd74;font-family:system-ui">LOCAL TEST FIXTURE · simulated RPC capacity, not live Testnet evidence.</div><main id="root" style="max-width:1100px;margin:0 auto;padding:16px"></main><script type="importmap">{"imports":{"qrcode-generator":"/qr-library.mjs"}}</script><script type="module">import {mountWallet} from '/wallet/workspace.js'; mountWallet(document.querySelector('#root'),{defaultAddress:${JSON.stringify(settings.watchedAddress)},getNode:()=>null,navigate:()=>{}});</script></body></html>`,'text/html');
      if(path==='/base.css'||path==='/wallet.css')return send(200,await readFile(new URL(path==='/base.css'?'../src/styles.css':'../src/wallet/wallet.css',import.meta.url)),'text/css');
      if(path==='/qr-library.mjs')return send(200,await readFile(new URL('../node_modules/qrcode-generator/dist/qrcode.mjs',import.meta.url)),'text/javascript');
      if(['/wallet/workspace.js','/wallet/observation.js','/wallet/amount.js','/sync/protocol.js','/sync/reliability.js','/sync/bookmark.js','/sync/qr.js','/sync/clock.js','/sync/source-vault.js','/sync/ticker.js'].includes(path))return send(200,await readFile(resolve(compiled,'.'+path)),'text/javascript');
      return send(404,{error:'Not found'});
    }catch{return send(500,{error:'Fixture failed'});}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return {url:`http://127.0.0.1:${server.address().port}`,setBalance:v=>{balance=v;},setOnline:v=>{online=v;},advanceTime:ms=>{offset+=ms;},setReadStatus:v=>{readStatus=v;},requests:()=>requests,close:()=>new Promise(r=>server.close(r)),node};
}
