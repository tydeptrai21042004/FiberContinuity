import { handleRelay, redisStore } from '../server/syncRelay.mjs';
export const config = { maxDuration: 15 };
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store, max-age=0');
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  // No cross-origin browser calls. Origin is checked against the deployed host.
  const origin=req.headers.origin;
  if(origin && origin!==`https://${req.headers.host}` && !(process.env.NODE_ENV!=='production' && origin===`http://${req.headers.host}`))return res.status(403).json({error:'Origin rejected'});
  if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'JSON required'});
  if(Number(req.headers['content-length']||0)>32768)return res.status(413).json({error:'Request too large'});
  try {const result=await handleRelay(typeof req.body==='string'?JSON.parse(req.body):req.body,redisStore());return res.status(result.status).json(result.body);}
  catch {return res.status(503).json({error:'Synchronization relay unavailable or not configured'});}
}
