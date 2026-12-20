import { createHash, timingSafeEqual } from 'node:crypto';
export const TTL_SECONDS = 1800;
const MAX_BODY = 32768;
export const READ_LIMIT=60, PUBLISH_LIMIT=60;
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
  const records = new Map(); let window = -1, creates = 0;
  function limited(r,action,limit){const minute=Math.floor(now()/60000);let rate=r[action];if(!rate||rate.minute!==minute)rate=r[action]={minute,count:0};return ++rate.count>limit;}
  function record(id) { const r = records.get(id); if (r && r.until <= now()) {records.delete(id); return null;} return r || null; }
  return {
    async create(id, r) { const minute=Math.floor(now()/60000); if(minute!==window){window=minute;creates=0;} if(++creates>120)return 'rate'; if(record(id))return 'exists'; records.set(id,{...r, until:now()+TTL_SECONDS*1000}); return 'ok'; },
    async read(id, hash) { const r=record(id); if(!r||!equal(r.readHash,hash))return null;if(limited(r,'readRate',READ_LIMIT))return 'rate';return {envelope:r.envelope??null, expiresAt:r.expiresAt}; },
    async publish(id, hash, envelope) { const r=record(id); if(!r || !equal(r.writeHash,hash))return 'missing'; if(limited(r,'publishRate',PUBLISH_LIMIT))return 'rate'; if(r.envelope && envelope.seq<=r.envelope.seq)return 'stale'; r.envelope=envelope; return 'ok'; },
    async revoke(id, hash) { const r=record(id); if(!r || !equal(r.writeHash,hash))return 'missing'; records.delete(id); return 'ok'; }
  };
}
const CREATE = `local count=redis.call('INCR',KEYS[2]); if count==1 then redis.call('EXPIRE',KEYS[2],60) end; if count>120 then return 'rate' end; if redis.call('EXISTS',KEYS[1])==1 then return 'exists' end; redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[2]); return 'ok'`;
const RATE = `local count=redis.call('INCR',KEYS[2]); if count==1 then redis.call('EXPIRE',KEYS[2],60) end; if count>tonumber(ARGV[#ARGV]) then return 'rate' end;`;
const READ = `local raw=redis.call('GET',KEYS[1]); if not raw then return false end; local r=cjson.decode(raw); if r.readHash~=ARGV[1] then return false end; ${RATE} return cjson.encode({envelope=r.envelope,expiresAt=r.expiresAt})`;
const PUBLISH = `local raw=redis.call('GET',KEYS[1]); if not raw then return 'missing' end; local r=cjson.decode(raw); if r.writeHash~=ARGV[1] then return 'missing' end; ${RATE} local e=cjson.decode(ARGV[2]); if r.envelope and r.envelope~=cjson.null and e.seq<=r.envelope.seq then return 'stale' end; r.envelope=e; local ttl=redis.call('PTTL',KEYS[1]); if ttl<=0 then return 'missing' end; redis.call('SET',KEYS[1],cjson.encode(r),'PX',ttl); return 'ok'`;
const REVOKE = `local raw=redis.call('GET',KEYS[1]); if not raw then return 'missing' end; local r=cjson.decode(raw); if r.writeHash~=ARGV[1] then return 'missing' end; redis.call('DEL',KEYS[1]); return 'ok'`;
export function redisStore({url=process.env.UPSTASH_REDIS_REST_URL, token=process.env.UPSTASH_REDIS_REST_TOKEN, fetcher=fetch, now=Date.now}={}) {
  if(!url || !token) throw Error('Relay not configured');
  const endpoint=new URL(url); if(endpoint.protocol!=='https:' || endpoint.username || endpoint.password) throw Error('Invalid Redis endpoint');
  async function cmd(args) { const res=await fetcher(endpoint,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'}); if(!res.ok)throw Error('Relay storage unavailable'); const result=await res.json(); if(result.error)throw Error('Relay storage error'); return result.result; }
  const key=id=>`fc:sync:v1:${id}`;
  const limitKey=(id,action)=>`${key(id)}:${action}:${Math.floor(now()/60000)}`;
  return {
    create:(id,r)=>cmd(['EVAL',CREATE,2,key(id),`fc:sync:v1:rate:${Math.floor(now()/60000)}`,JSON.stringify(r),TTL_SECONDS]),
    async read(id,h){const raw=await cmd(['EVAL',READ,2,key(id),limitKey(id,'read'),h,READ_LIMIT]); return raw==='rate'?'rate':raw ? JSON.parse(raw) : null;},
    publish:(id,h,e)=>cmd(['EVAL',PUBLISH,2,key(id),limitKey(id,'publish'),h,JSON.stringify(e),PUBLISH_LIMIT]),
    revoke:(id,h)=>cmd(['EVAL',REVOKE,1,key(id),h])
  };
}
export async function handleRelay(input,store) {
  if(!input || typeof input!=='object' || Array.isArray(input))return reply(400,{error:'Invalid request'});
  if(Buffer.byteLength(JSON.stringify(input),'utf8')>MAX_BODY)return reply(413,{error:'Request too large'});
  const {action,id,token}=input;
  if(!['create','read','publish','revoke'].includes(action) || !hex(id,idPattern) || !hex(token,tokenPattern))return reply(400,{error:'Invalid request'});
  const allowed=['action','id','token',...(action==='create'?['readHash']:action==='publish'?['envelope']:[])];
  if(Object.keys(input).some(k=>!allowed.includes(k)))return reply(400,{error:'Unexpected request fields'});
  const hash=sha(token);
  if(action==='create') {
    if(!hex(input.readHash,tokenPattern) || equal(hash,input.readHash))return reply(400,{error:'Invalid reader capability'});
    const expiresAt=Date.now()+TTL_SECONDS*1000;
    const status=await store.create(id,{writeHash:hash,readHash:input.readHash,envelope:null,expiresAt});
    return status==='ok'?reply(201,{expiresAt}):reply(status==='rate'?429:409,{error:status==='rate'?'Pairing rate limit':'Session already exists'});
  }
  if(action==='read'){const result=await store.read(id,hash);return result==='rate'?reply(429,{error:'Read rate limit'}):result?reply(200,result):reply(404,{error:'Link expired or revoked'});}
  if(action==='publish' && !validEnvelope(input.envelope))return reply(400,{error:'Invalid encrypted envelope'});
  const status=action==='publish'?await store.publish(id,hash,{v:1,seq:input.envelope.seq,iv:input.envelope.iv,data:input.envelope.data}):await store.revoke(id,hash);
  return status==='ok'?reply(200,{ok:true}):reply(status==='rate'?429:status==='stale'?409:404,{error:status==='rate'?'Publish rate limit':status==='stale'?'Stale sequence':'Link expired or revoked'});
}
