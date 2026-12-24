import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { isIPv6 } from 'node:net';
export const TTL_SECONDS = 1800;
const MAX_BODY = 32768;
export const READ_LIMIT=60, PUBLISH_LIMIT=60;
// Link creation: one network address can use a small share of the global budget,
// so a single caller cannot stop everybody else from pairing.
export const CLIENT_CREATE_LIMIT=12, GLOBAL_CREATE_LIMIT=600;
/** Storage failure with a stable, secret-free code for logs, health checks and support. */
export class RelayStorageError extends Error { constructor(code){super('Relay storage unavailable');this.name='RelayStorageError';this.code=code;} }
const idPattern = /^[a-f0-9]{32}$/;
const tokenPattern = /^[a-f0-9]{64}$/;
const hex = (value, regex) => typeof value === 'string' && regex.test(value);
const sha = value => createHash('sha256').update(value).digest('hex');
const equal = (a,b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const reply = (status, body) => ({status, body});
function validEnvelope(e) {
  return e && typeof e==='object' && !Array.isArray(e) && Object.keys(e).every(k=>['v','seq','iv','data'].includes(k)) && e.v === 1 && Number.isSafeInteger(e.seq) && e.seq > 0 && e.seq <= 0xffffffff &&
    typeof e.iv === 'string' && /^[A-Za-z0-9+/]{16}$/.test(e.iv) &&
    typeof e.data === 'string' && e.data.length >= 24 && e.data.length <= 24000 && e.data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(e.data);
}
// Test-only in-memory implementation; production never falls back to it.
export function memoryStore(now = Date.now) {
  const records = new Map(), clients = new Map(); let window = -1, creates = 0;
  function limited(r,action,limit){const minute=Math.floor(now()/60000);let rate=r[action];if(!rate||rate.minute!==minute)rate=r[action]={minute,count:0};return ++rate.count>limit;}
  function record(id) { const r = records.get(id); if (r && r.until <= now()) {records.delete(id); return null;} return r || null; }
  return {
    async create(id, r, client) { const minute=Math.floor(now()/60000); if(minute!==window){window=minute;creates=0;clients.clear();} if(client){const n=(clients.get(client)||0)+1;clients.set(client,n);if(n>CLIENT_CREATE_LIMIT)return 'rate';} if(++creates>GLOBAL_CREATE_LIMIT)return 'rate'; if(record(id))return 'exists'; records.set(id,{...r, until:now()+TTL_SECONDS*1000}); return 'ok'; },
    async read(id, hash) { const r=record(id); if(!r||!equal(r.readHash,hash))return null;if(limited(r,'readRate',READ_LIMIT))return 'rate';r.seenAt=now();return {envelope:r.envelope??null, expiresAt:r.expiresAt}; },
    async publish(id, hash, envelope) { const r=record(id); if(!r || !equal(r.writeHash,hash))return 'missing'; if(limited(r,'publishRate',PUBLISH_LIMIT))return 'rate'; if(r.envelope && envelope.seq<=r.envelope.seq)return 'stale'; r.envelope=envelope; return {status:'ok',seenAt:r.seenAt??null}; },
    async status(id, hash) { const r=record(id); if(!r || !equal(r.writeHash,hash))return null; if(limited(r,'publishRate',PUBLISH_LIMIT))return 'rate'; return {expiresAt:r.expiresAt, seq:r.envelope?.seq??0, seenAt:r.seenAt??null}; },
    async revoke(id, hash) { const r=record(id); if(!r || !equal(r.writeHash,hash))return 'missing'; records.delete(id); return 'ok'; },
    async ping() { return true; }
  };
}
// The per-client counter is checked first, so refused callers never consume the global budget.
const CREATE = `if KEYS[3] then local mine=redis.call('INCR',KEYS[3]); if mine==1 then redis.call('EXPIRE',KEYS[3],60) end; if mine>tonumber(ARGV[4]) then return 'rate' end end; local count=redis.call('INCR',KEYS[2]); if count==1 then redis.call('EXPIRE',KEYS[2],60) end; if count>tonumber(ARGV[3]) then return 'rate' end; if redis.call('EXISTS',KEYS[1])==1 then return 'exists' end; redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[2]); return 'ok'`;
const RATE = `local count=redis.call('INCR',KEYS[2]); if count==1 then redis.call('EXPIRE',KEYS[2],60) end; if count>tonumber(ARGV[#ARGV]) then return 'rate' end;`;
const READ = `local raw=redis.call('GET',KEYS[1]); if not raw then return false end; local r=cjson.decode(raw); if r.readHash~=ARGV[1] then return false end; ${RATE} redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]); return cjson.encode({envelope=r.envelope,expiresAt=r.expiresAt})`;
const PUBLISH = `local raw=redis.call('GET',KEYS[1]); if not raw then return 'missing' end; local r=cjson.decode(raw); if r.writeHash~=ARGV[1] then return 'missing' end; ${RATE} local e=cjson.decode(ARGV[2]); if r.envelope and r.envelope~=cjson.null and e.seq<=r.envelope.seq then return 'stale' end; r.envelope=e; local ttl=redis.call('PTTL',KEYS[1]); if ttl<=0 then return 'missing' end; redis.call('SET',KEYS[1],cjson.encode(r),'PX',ttl); return 'ok:'..(redis.call('GET',KEYS[3]) or '')`;
// For the source only: continue after a reload without appearing as a viewer.
const STATUS = `local raw=redis.call('GET',KEYS[1]); if not raw then return false end; local r=cjson.decode(raw); if r.writeHash~=ARGV[1] then return false end; ${RATE} local seq=0; if r.envelope and r.envelope~=cjson.null then seq=r.envelope.seq end; return cjson.encode({expiresAt=r.expiresAt,seq=seq,seenAt=tonumber(redis.call('GET',KEYS[3]) or '')})`;
const REVOKE = `local raw=redis.call('GET',KEYS[1]); if not raw then return 'missing' end; local r=cjson.decode(raw); if r.writeHash~=ARGV[1] then return 'missing' end; redis.call('DEL',KEYS[1],KEYS[2]); return 'ok'`;
// Vercel's Upstash integration can inject KV_REST_API_* instead of UPSTASH_REDIS_REST_*; accept a complete pair of either.
export function redisCredentials(env=process.env) {
  for(const [u,t] of [['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'],['KV_REST_API_URL','KV_REST_API_TOKEN']]) {
    const url=env[u]?.trim(), token=env[t]?.trim(); if(url&&token)return {url,token};
  }
  return {url:'',token:''};
}
export function redisStore({url, token, fetcher=fetch, now=Date.now}={}) {
  if(url===undefined&&token===undefined)({url,token}=redisCredentials());
  if(!url || !token) throw new RelayStorageError('RELAY_NOT_CONFIGURED');
  let endpoint;try{endpoint=new URL(url);}catch{throw new RelayStorageError('RELAY_BAD_URL');}
  if(endpoint.protocol!=='https:' || endpoint.username || endpoint.password) throw new RelayStorageError('RELAY_BAD_URL');
  async function cmd(args) {
    let res;
    try{res=await fetcher(endpoint,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'});}
    catch{throw new RelayStorageError('RELAY_STORAGE_UNREACHABLE');}
    let result=null;try{result=await res.json();}catch{/* non-JSON storage failure */}
    if(!res.ok||!result||result.error){
      // Classify only; the provider's own text can contain identifiers and is never forwarded.
      const text=String(result?.error||'');
      throw new RelayStorageError(res.status===401||res.status===403||/WRONGPASS|unauthorized|NOPERM/i.test(text)?'RELAY_STORAGE_AUTH':res.status===429||/limit exceeded|quota/i.test(text)?'RELAY_STORAGE_QUOTA':'RELAY_STORAGE_ERROR');
    }
    return result.result;
  }
  const key=id=>`fc:sync:v1:${id}`;
  // When a link was last read. Only a time: no address, browser or other detail.
  const seenKey=id=>`${key(id)}:seen`;
  const limitKey=(id,action)=>`${key(id)}:${action}:${Math.floor(now()/60000)}`;
  return {
    create:(id,r,client)=>{
      const minute=Math.floor(now()/60000);
      const keys=[key(id),`fc:sync:v1:rate:${minute}`];
      // Keyed hash: raw network addresses are never written to storage.
      if(client)keys.push(`fc:sync:v1:client:${createHmac('sha256',token).update(client).digest('hex').slice(0,32)}:${minute}`);
      return cmd(['EVAL',CREATE,keys.length,...keys,JSON.stringify(r),TTL_SECONDS,GLOBAL_CREATE_LIMIT,CLIENT_CREATE_LIMIT]);
    },
    async ping(){if(await cmd(['PING'])!=='PONG')throw new RelayStorageError('RELAY_STORAGE_ERROR');return true;},
    async read(id,h){const raw=await cmd(['EVAL',READ,3,key(id),limitKey(id,'read'),seenKey(id),h,now(),TTL_SECONDS,READ_LIMIT]); return raw==='rate'?'rate':raw ? JSON.parse(raw) : null;},
    async publish(id,h,e){const r=await cmd(['EVAL',PUBLISH,3,key(id),limitKey(id,'publish'),seenKey(id),h,JSON.stringify(e),PUBLISH_LIMIT]);return typeof r==='string'&&r.startsWith('ok')?{status:'ok',seenAt:Number(r.slice(3))||null}:r;},
    async status(id,h){const raw=await cmd(['EVAL',STATUS,3,key(id),limitKey(id,'publish'),seenKey(id),h,PUBLISH_LIMIT]);return raw==='rate'?'rate':raw?{seenAt:null,...JSON.parse(raw)}:null;},
    revoke:(id,h)=>cmd(['EVAL',REVOKE,2,key(id),seenKey(id),h])
  };
}
/** Address used only for the creation quota. IPv6 is grouped by /64, the usual size of one subscriber. */
export function clientAddress(headers={}) {
  // Vercel sets these itself and overwrites values sent by a caller.
  const raw=headers['x-vercel-forwarded-for']||headers['x-real-ip']||headers['x-forwarded-for'];
  const ip=String(Array.isArray(raw)?raw[0]:raw||'').split(',')[0].trim().toLowerCase();
  if(!ip)return undefined;
  if(!isIPv6(ip))return ip.replace(/^::ffff:/,'');
  if(ip.startsWith('::ffff:')&&ip.includes('.'))return ip.slice(7);
  const [head,tail='']=ip.split('::'), left=head?head.split(':'):[], right=tail?tail.split(':'):[];
  const groups=ip.includes('::')?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right]:left;
  return groups.slice(0,4).map(g=>g.replace(/^0+(?=.)/,'')).join(':')+'::/64';
}
/** Every reply carries the relay's clock, so devices never compare their own clocks with each other. */
export async function handleRelay(input,store,options) {
  const result=await relayAction(input,store,options);
  return {status:result.status,body:{...result.body,now:Date.now()}};
}
async function relayAction(input,store,{client}={}) {
  if(!input || typeof input!=='object' || Array.isArray(input))return reply(400,{error:'Invalid request'});
  if(Buffer.byteLength(JSON.stringify(input),'utf8')>MAX_BODY)return reply(413,{error:'Request too large'});
  const {action,id,token}=input;
  if(!['create','read','publish','status','revoke'].includes(action) || !hex(id,idPattern) || !hex(token,tokenPattern))return reply(400,{error:'Invalid request'});
  const allowed=['action','id','token',...(action==='create'?['readHash']:action==='publish'?['envelope']:[])];
  if(Object.keys(input).some(k=>!allowed.includes(k)))return reply(400,{error:'Unexpected request fields'});
  const hash=sha(token);
  if(action==='create') {
    if(!hex(input.readHash,tokenPattern) || equal(hash,input.readHash))return reply(400,{error:'Invalid reader capability'});
    const expiresAt=Date.now()+TTL_SECONDS*1000;
    const status=await store.create(id,{writeHash:hash,readHash:input.readHash,envelope:null,expiresAt},client);
    return status==='ok'?reply(201,{expiresAt}):reply(status==='rate'?429:409,{error:status==='rate'?'Pairing rate limit':'Session already exists'});
  }
  if(action==='read'){const result=await store.read(id,hash);return result==='rate'?reply(429,{error:'Read rate limit'}):result?reply(200,result):reply(404,{error:'Link expired or revoked'});}
  if(action==='status'){const result=await store.status(id,hash);return result==='rate'?reply(429,{error:'Publish rate limit'}):result?reply(200,result):reply(404,{error:'Link expired or revoked'});}
  if(action==='publish' && !validEnvelope(input.envelope))return reply(400,{error:'Invalid encrypted envelope'});
  const outcome=action==='publish'?await store.publish(id,hash,{v:1,seq:input.envelope.seq,iv:input.envelope.iv,data:input.envelope.data}):await store.revoke(id,hash);
  const status=outcome?.status??outcome;
  return status==='ok'?reply(200,action==='publish'?{ok:true,seenAt:outcome.seenAt??null}:{ok:true}):reply(status==='rate'?429:status==='stale'?409:404,{error:status==='rate'?'Publish rate limit':status==='stale'?'Stale sequence':'Link expired or revoked'});
}
