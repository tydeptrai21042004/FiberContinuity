// Run against an isolated local Redis service, not production or Upstash.
// The production adapter constructs the actual EVAL commands; this bridge
// translates its HTTP payload to the local Redis protocol for integration tests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from 'redis';
import {randomBytes,createHash} from 'node:crypto';
import {redisStore,handleRelay,READ_LIMIT,PUBLISH_LIMIT} from '../server/syncRelay.mjs';
const port=Number(process.env.FC_REDIS_PORT||6379);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local Redis port');
const client=createClient({url:'redis://127.0.0.1:'+port,socket:{connectTimeout:3000,reconnectStrategy:false}});
client.on('error',()=>{});
const random=n=>randomBytes(n).toString('hex');
const envelope=seq=>({v:1,seq,iv:randomBytes(12).toString('base64'),data:randomBytes(32).toString('base64')});
test('real Redis Lua: capability separation, atomic writes, quota, TTL and revocation',async()=>{
  await client.connect();
  const ids=[];let now=Date.now();
  const store=redisStore({url:'https://fixture.invalid',token:'fixture-only',now:()=>now,fetcher:async(_url,opts)=>{
    const args=JSON.parse(opts.body).map(String);
    assert.equal(args[0],'EVAL');
    assert.equal(opts.headers.authorization,'Bearer fixture-only');
    const result=await client.sendCommand(args);
    return new Response(JSON.stringify({result}));
  }});
  const setup=async()=>{const id=random(16),write=random(32),read=random(32);ids.push(id);const call=(action,token,extra={})=>handleRelay({action,id,token,...extra},store);
    assert.equal((await call('create',write,{readHash:createHash('sha256').update(read).digest('hex')})).status,201);
    return {id,write,read,call};};
  try{
    const a=await setup(),b=await setup();
    const key='fc:sync:v1:'+a.id;
    const initialTtl=await client.pTTL(key);assert(initialTtl>0&&initialTtl<=1800000);
    for(let i=0;i<READ_LIMIT+1;i++)assert.equal((await a.call('read',a.write)).status,404);
    assert.equal((await a.call('revoke',a.read)).status,404);
    const writes=await Promise.all([1,3,2,5,4].map(seq=>a.call('publish',a.write,{envelope:envelope(seq)})));
    assert(writes.every(x=>x.status===200||x.status===409));assert.equal((await a.call('read',a.read)).body.envelope.seq,5);
    const after=await client.pTTL(key);assert(after>0&&after<=initialTtl);
    for(let i=1;i<READ_LIMIT;i++)assert.equal((await a.call('read',a.read)).status,200);
    assert.equal((await a.call('read',a.read)).status,429);assert.equal((await b.call('read',b.read)).status,200);
    for(let i=5;i<PUBLISH_LIMIT;i++)await a.call('publish',a.write,{envelope:envelope(i+1)});
    assert.equal((await a.call('publish',a.write,{envelope:envelope(1000)})).status,429);
    now+=60000;assert.equal((await a.call('read',a.read)).status,200);
    assert.equal((await a.call('publish',a.write,{envelope:envelope(1001)})).status,200);
    assert.equal((await a.call('read',a.read)).body.envelope.seq,1001);
    assert.equal((await a.call('revoke',a.write)).status,200);assert.equal(await client.exists(key),0);
    assert.equal((await a.call('read',a.read)).status,404);assert.equal((await b.call('read',b.read)).status,200);
    await client.pExpire('fc:sync:v1:'+b.id,1);await new Promise(r=>setTimeout(r,30));assert.equal((await b.call('read',b.read)).status,404);
  }finally{
    for(const id of ids){const keys=await client.keys('fc:sync:v1:'+id+'*');if(keys.length)await client.del(keys);}
    await client.quit();
  }
});
