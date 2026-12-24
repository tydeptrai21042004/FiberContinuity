import {readFileSync, mkdtempSync, writeFileSync, copyFileSync, rmSync, mkdirSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=process.cwd(), temp=mkdtempSync(join(tmpdir(),'fc-sdk-consumer-'));
function run(command,args,cwd){const result=spawnSync(command,args,{cwd,stdio:'inherit',shell:process.platform==='win32'&&command==='npm'});if(result.status!==0)throw Error(`${command} failed: ${result.status}`);}
try{
  run(process.execPath,['scripts/build-sdk.mjs'],root);
  const release=resolve(root,'releases');mkdirSync(release,{recursive:true});
  run('npm',['pack','./packages/browser-sdk','--pack-destination',release],root);
  const {version}=JSON.parse(readFileSync(join(root,'packages/browser-sdk/package.json'),'utf8'));
  const tar=join(release,`fibercontinuity-browser-sdk-${version}.tgz`);
  writeFileSync(join(temp,'package.json'),JSON.stringify({name:'external-fc-consumer',private:true,type:'module'}));
  run('npm',['install',tar,'--prefer-offline','--ignore-scripts','--omit=peer','--no-audit','--no-fund'],temp);
  copyFileSync(join(root,'consumer-tests/sdk-consumer.test.mjs'),join(temp,'sdk-consumer.test.mjs'));
  copyFileSync(join(root,'consumer-tests/sync-consumer.test.mjs'),join(temp,'sync-consumer.test.mjs'));
  copyFileSync(join(root,'consumer-tests/types.ts'),join(temp,'types.ts'));
  run(process.execPath,['--test','sdk-consumer.test.mjs','sync-consumer.test.mjs'],temp);
  const local=resolve(root,'node_modules/typescript/bin/tsc');
  const {existsSync}=await import('node:fs');
  const args=['--noEmit','--strict','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext','--lib','ES2022,DOM','types.ts'];
  if(existsSync(local))run(process.execPath,[local,...args],temp);else run('tsc',args,temp);
  console.log('PASS: installed tarball, independent runtime tests, and public declarations.');
}finally{rmSync(temp,{recursive:true,force:true});}
