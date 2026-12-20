import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeObservation, isFreshObservation } from '../src/wallet/observation.ts';
import { verifyCkbTestnetRpc } from '../src/core/testnetReadiness.ts';
import { checkPublicTestnet, settings } from '../server/ckbMonitor.mjs';

const now=Date.parse('2026-12-20T00:00:00Z'), address=settings.watchedAddress;
const good={address,network:'ckb_testnet',complete:true,synced:true,capacityCKB:'0.00000000',at:new Date(now).toISOString()};
test('zero capacity is a valid observation, not missing data',()=>assert.deepEqual(decodeObservation(good,address,now),
  {capacityCKB:'0.00000000',balanceObservedAt:good.at,balanceState:'fresh'}));
for (const [name,patch] of Object.entries({
  incomplete:{complete:false}, syncing:{synced:false}, wrongType:{capacityCKB:123},
  noPrecision:{capacityCKB:'1.2'}, negative:{capacityCKB:'-1.00000000'}, missingTime:{at:undefined},
  badTime:{at:'not-a-date'}, stale:{at:new Date(now-60_000).toISOString()},
  future:{at:new Date(now+60_000).toISOString()}, oversized:{capacityCKB:'1'.repeat(31)+'.00000000'},
})) test('wallet fails closed: '+name,()=>assert.equal(decodeObservation({...good,...patch},address,now).capacityCKB,null));
for (const [name,patch] of Object.entries({wrongChain:{network:'ckb'},wrongAddress:{address:'ckt1other'}})) {
  test('wallet rejects '+name,()=>assert.throws(()=>decodeObservation({...good,...patch},address,now)));
}
test('malformed wallet payload rejected',()=>{for(const x of [null,42,[],undefined])assert.throws(()=>decodeObservation(x,address,now));});
test('freshness boundary and future clock skew',()=> {
  assert(isFreshObservation(new Date(now-59_999).toISOString(),now));
  assert(!isFreshObservation(new Date(now-60_000).toISOString(),now));
  assert(!isFreshObservation(new Date(now+60_000).toISOString(),now));
  assert(!isFreshObservation(null,now));
});
test('RPC HTTP error fails before reading chain data',async()=> {
  await assert.rejects(verifyCkbTestnetRpc('https://testnet.ckbapp.dev/', async()=>new Response('',{status:503})),/HTTP 503/);
});
test('RPC network failure fails closed',async()=> {
  await assert.rejects(verifyCkbTestnetRpc('https://testnet.ckbapp.dev/',async()=>{throw Error('offline');}),/RPC test failed/);
});
test('RPC request abort reaches the transport',async()=> {
  const fetcher=async (_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));
  await assert.rejects(verifyCkbTestnetRpc('https://testnet.ckbapp.dev/',fetcher,10),/aborted/);
});
const chain={chain:'ckb_testnet',is_initial_block_download:false};
test('indexer rejects cyclic cursors, even nonconsecutive repeats',async()=>{
  let i=0;const page=Array.from({length:100},()=>({output:{capacity:'0x1'}}));
  const result=await checkPublicTestnet({call:async method=>method==='get_blockchain_info'?chain:{objects:page,last_cursor:['0x01','0x02','0x01'][i++]}});
  assert.equal(i,3);assert.equal(result.capacityCKB,null);assert.equal(result.complete,false);
});
test('indexer rejects capacity wider than uint64',async()=>{
  const result=await checkPublicTestnet({call:async method=>method==='get_blockchain_info'?chain:{objects:[{output:{capacity:'0x10000000000000000'}}]}});
  assert.equal(result.capacityCKB,null);assert.equal(result.complete,false);
});
test('exact uint64 capacity remains precise',async()=>{
  const result=await checkPublicTestnet({call:async method=>method==='get_blockchain_info'?chain:{objects:[{output:{capacity:'0xffffffffffffffff'}}]}});
  assert.equal(result.capacityCKB,'184467440737.09551615');
});
