import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startSyncTestServer} from './sync-test-server.mjs';
const dir=mkdtempSync(join(tmpdir(),'fc-sync-demo-'));
let server;
try{
  execFileSync(process.env.FC_TSC||'tsc',['--strict','--target','es2022','--module','es2022','--moduleResolution','bundler','--lib','es2022,dom','--outDir',dir,'src/sync/protocol.ts','src/wallet/workspace.ts'],{stdio:'inherit'});
  server=await startSyncTestServer({compiled:dir,port:4175});
  console.log(`FIXTURE ONLY: ${server.url}\nOpen two separate browser profiles and share a link. Every 20 seconds the fixture capacity changes. Ctrl+C to stop.`);
  let value=125;const timer=setInterval(()=>server.setBalance(`${++value}.00000000`),20000);
  await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);});clearInterval(timer);
}finally{await server?.close();rmSync(dir,{recursive:true,force:true});}
