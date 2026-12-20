import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceFingerprint } from '../scripts/source-fingerprint.mjs';
const root=new URL('../',import.meta.url);
const json=(name)=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
test('root manifest and lockfile agree on app and exact Fiber runtime',()=>{
  const pkg=json('package.json'), lock=json('package-lock.json');
  assert.equal(pkg.version,lock.version);assert.equal(pkg.version,lock.packages[''].version);
  assert.equal(pkg.dependencies['@nervosnetwork/fiber-js'],'0.10.1');
  assert.deepEqual(pkg.dependencies,lock.packages[''].dependencies);
  assert.deepEqual(pkg.devDependencies,lock.packages[''].devDependencies);
  assert.equal(lock.packages['node_modules/@nervosnetwork/fiber-js'].version,'0.10.1');
  assert.match(lock.packages['node_modules/@nervosnetwork/fiber-js'].integrity,/^sha512-/);
});
test('hosting isolation and security headers are present',()=>{
  const cfg=json('vercel.json'), h=Object.fromEntries(cfg.headers.find(r=>r.source==='/(.*)').headers.map(x=>[x.key,x.value]));
  assert.equal(h['Cross-Origin-Opener-Policy'],'same-origin');
  assert.equal(h['Cross-Origin-Embedder-Policy'],'require-corp');
  assert.equal(h['Cross-Origin-Resource-Policy'],'same-origin');
  assert.equal(h['Referrer-Policy'],'no-referrer');
  assert.match(h['Content-Security-Policy'],/frame-ancestors 'none'/);
  assert.match(h['Content-Security-Policy'],/script-src 'self' 'wasm-unsafe-eval'/);
  assert.match(cfg.installCommand,/^npm ci /);
});
test('fingerprint changes on source, lockfile, hosting, TS configuration, and added script changes',()=>{
  const temp=mkdtempSync(join(tmpdir(),'fc-week1-fingerprint-'));
  try {
    for(const name of ['src','api','server','scripts','package.json','package-lock.json','vite.config.ts','public-testnet-config.json','index.html','vercel.json','tsconfig.json','tsconfig.app.json','tsconfig.node.json'])cpSync(new URL(name,root),join(temp,name),{recursive:true});
    const copy=pathToFileURL(temp+'/'), original=sourceFingerprint();
    assert.equal(sourceFingerprint(copy),original);
    for(const name of ['src/App.tsx','package-lock.json','vercel.json','tsconfig.app.json']){
      const path=join(temp,name), bytes=readFileSync(path);
      writeFileSync(path,Buffer.concat([bytes,Buffer.from('\n')]));
      assert.notEqual(sourceFingerprint(copy),original,name);
      writeFileSync(path,bytes);assert.equal(sourceFingerprint(copy),original);
    }
    writeFileSync(join(temp,'scripts/added.mjs'),'export const x=1;');
    assert.notEqual(sourceFingerprint(copy),original);
  }finally{rmSync(temp,{recursive:true,force:true});}
});
