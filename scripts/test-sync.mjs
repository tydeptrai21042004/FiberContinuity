import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=mkdtempSync(join(tmpdir(),'fc-sync-'));
try{
  execFileSync(process.env.FC_TSC||'tsc',['--strict','--target','es2022','--module','es2022','--moduleResolution','bundler','--lib','es2022,dom','--outDir',dir,'src/sync/protocol.ts','src/wallet/workspace.ts'],{stdio:'inherit'});
  const env={...process.env,FC_SYNC_PROTOCOL:pathToFileURL(join(dir,'sync/protocol.js')).href,FC_SYNC_COMPILED:dir};
  const week2=process.argv.includes('--week2');
  execFileSync(process.execPath,['--test',week2?'tests/week2-sync.test.mjs':'tests/sync.test.mjs'],{stdio:'inherit',env});
  if(process.argv.includes('--browser'))execFileSync(process.execPath,[week2?'scripts/test-week2-browser.mjs':'scripts/test-sync-browser.mjs'],{stdio:'inherit',env});
}finally{rmSync(dir,{recursive:true,force:true});}
