// Reproducible, non-destructive Week 1 gate. Reports command outcomes only.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { sourceFingerprint } from './source-fingerprint.mjs';
import pkg from '../package.json' with {type:'json'};
const browser=process.argv.includes('--browser');
const steps=['runtime:verify','check','test:hosted-api','test:week1','test:sync','build','sdk:test'];
if(browser)steps.push('test:wallet-browser','test:runtime:package-browser','test:sync:browser');
const report={schema:'fiber-continuity-week1-verification-v1',app:pkg.version,runtime:pkg.dependencies['@nervosnetwork/fiber-js'],sourceFingerprint:sourceFingerprint(),node:process.version,scope:'local verification; no live Testnet recovery or hosted attestation',startedAt:new Date().toISOString(),checks:[],fundedChannelRecoveryVerified:false};
for(const script of steps){
  const started=Date.now();
  const result=spawnSync('npm',['run',script],{stdio:'inherit',shell:process.platform==='win32',timeout:180000});
  report.checks.push({script,status:result.status===0?'passed':'failed',durationMs:Date.now()-started});
}
report.completedAt=new Date().toISOString();
report.verdict=report.checks.every(x=>x.status==='passed')?'passed':'failed';
mkdirSync('evidence/runs',{recursive:true});
writeFileSync('evidence/runs/week1-verification.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(report.verdict!=='passed')process.exitCode=1;
