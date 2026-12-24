// node scripts/run-probes.mjs   (compiles the sync client to a temp folder, then runs the probes)
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'fc-probe-'));
try{
  execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--strict','--target','es2022','--module','es2022','--moduleResolution','bundler','--lib','es2022,dom','--outDir',dir,'src/sync/protocol.ts','src/wallet/workspace.ts'],{stdio:'inherit'});
  execFileSync(process.execPath,['scripts/probe-reliability.mjs'],{stdio:'inherit',env:{...process.env,FC_SYNC_COMPILED:dir}});
}catch(e){process.exitCode=e.status||1;}finally{rmSync(dir,{recursive:true,force:true});}
