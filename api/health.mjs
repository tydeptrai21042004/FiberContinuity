import { relayStore } from '../server/relayStore.mjs';
export const config = { maxDuration: 10 };
/** Public, secret-free answer to "does device pairing work right now?". */
export function healthHandler(storeFactory=relayStore) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','no-store, max-age=0');
    if(req.method!=='GET')return res.status(405).json({error:'GET required'});
    try { const store=storeFactory(); await store.ping(); return res.status(200).json({ok:true,relay:'ok',...(store.storage?{storage:store.storage}:{}),now:Date.now()}); }
    catch(error) {
      const code=typeof error?.code==='string'&&/^RELAY_[A-Z_]{3,40}$/.test(error.code)?error.code:'RELAY_ERROR';
      return res.status(503).json({ok:false,relay:code,now:Date.now()});
    }
  };
}
export default healthHandler();
