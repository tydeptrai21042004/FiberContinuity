import { clientAddress, handleRelay } from '../server/syncRelay.mjs';
import { relayStore } from '../server/relayStore.mjs';
export const config = { maxDuration: 15 };
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store, max-age=0');
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  // No cross-origin browser calls. Origin is checked against the deployed host.
  const origin=req.headers.origin;
  if(origin && origin!==`https://${req.headers.host}` && !(process.env.NODE_ENV!=='production' && origin===`http://${req.headers.host}`))return res.status(403).json({error:'Origin rejected'});
  if(String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase()!=='application/json')return res.status(415).json({error:'JSON required'});
  if(Number(req.headers['content-length']||0)>32768)return res.status(413).json({error:'Request too large'});
  let input;try{input=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'Invalid JSON'});}
  if(!input||typeof input!=='object'||Array.isArray(input))return res.status(400).json({error:'Invalid request'});
  try {const result=await handleRelay(input,relayStore(),{client:clientAddress(req.headers)});if(result.status===429)res.setHeader('Retry-After','60');return res.status(result.status).json(result.body);}
  catch (error) {
    const code=typeof error?.code==='string'&&/^RELAY_[A-Z_]{3,40}$/.test(error.code)?error.code:'RELAY_ERROR';
    console.error('[FiberContinuity][sync-relay]',JSON.stringify({at:new Date().toISOString(),code}));
    return res.status(503).json({error:'Synchronization relay unavailable or not configured',code,now:Date.now()});
  }
}
