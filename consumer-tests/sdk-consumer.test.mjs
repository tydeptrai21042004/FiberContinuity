// This test is copied outside the repository and imports ONLY the installed tarball.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryClient, isSafePreflight, parseArchive, publicRecoverySummary} from '@fibercontinuity/browser-sdk';
import {createTestnetObserver, getRuntimeSupport} from '@fibercontinuity/browser-sdk/fiber-wasm';
const password = 'test-only-long-password';
test('external consumer: complete encrypted simulation, with negative recovery cases', async()=>{
  const client = createRecoveryClient();
  const before = await client.inspect();
  const backup = parseArchive(JSON.stringify(await client.createBackup(password)));
  await client.authenticate(backup,password);
  await assert.rejects(client.authenticate(backup,'incorrect-password'));
  const tampered = structuredClone(backup);
  tampered.ciphertext = (tampered.ciphertext[0]==='A'?'B':'A')+tampered.ciphertext.slice(1);
  await assert.rejects(client.authenticate(tampered,password));
  await assert.rejects(client.restore(backup,password),/target/i);
  client.simulateLoss();
  assert.equal((await client.inspect()).channels.length,0);
  assert.equal(isSafePreflight(await client.preflight(backup,password)),true);
  await assert.rejects(client.restore(backup,'incorrect-password'));
  assert.equal((await client.inspect()).channels.length,0);
  const report = await client.restore(backup,password);
  assert.equal(report.overall,'healthy');
  assert.equal((await client.inspect()).nodeId,before.nodeId);
  const summary = publicRecoverySummary(report,client.support);
  assert.equal(summary.mode,'simulation');
  assert.equal(summary.fundedChannelRecoveryVerified,false);
  assert.ok(!JSON.stringify(summary).includes(before.nodeId));
});
test('overlapping operations are rejected, even simulated loss', async()=>{
  const client=createRecoveryClient(); const pending=client.createBackup(password);
  assert.throws(()=>client.simulateLoss(),{code:'OPERATION_CONFLICT'});
  await assert.rejects(client.createBackup(password),{code:'OPERATION_CONFLICT'});
  await pending;
});
test('unvalidated runtimes cannot reach provider or mutate data through SDK', async()=>{
  let calls=0;
  for(const version of ['0.9.1','0.10.0','0.10.1','unknown']){
    assert.equal(getRuntimeSupport(version).recoveryEnabled,false);
    const observer=createTestnetObserver({version,networkIdentity:'testnet-example',fiber:{async invokeCommand(){calls++; throw Error('unexpected call');}}});
    for(const operation of [()=>observer.createBackup(password),()=>observer.authenticate({},password),()=>observer.preflight({},password),()=>observer.restore({},password)]){
      await assert.rejects(operation(),{code:'RUNTIME_NOT_VERIFIED'});
    }
  }
  assert.equal(calls,0);
});
