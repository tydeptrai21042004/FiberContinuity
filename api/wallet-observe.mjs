import { checkPublicTestnet, decodeTestnetLock } from '../server/ckbMonitor.mjs';
import { clientAddress } from '../server/syncRelay.mjs';
import { observeGuard } from '../server/observeGuard.mjs';
const guard = observeGuard();
export const config = { maxDuration: 30 };
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store, max-age=0');
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  const origin=req.headers.origin;
  if(origin && origin!==`https://${req.headers.host}` && !(process.env.NODE_ENV!=='production' && origin===`http://${req.headers.host}`))return res.status(403).json({error:'Origin rejected'});
  if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'JSON required'});
  if(Number(req.headers['content-length']||0)>2048)return res.status(413).json({error:'Request too large'});
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'Invalid request'});}
  const address=body?.address;
  try { decodeTestnetLock(address); } catch {return res.status(400).json({error:'Enter a valid full CKB Testnet address'});}
  if(!guard.allow(clientAddress(req.headers))){res.setHeader('Retry-After','60');return res.status(429).json({error:'Too many balance requests; try again in a minute',now:Date.now()});}
  try { return res.status(200).json({...await guard.share(address,()=>checkPublicTestnet({address,maxPages:2})),now:Date.now()}); }
  catch { return res.status(503).json({error:'CKB Testnet observation unavailable'}); }
}
