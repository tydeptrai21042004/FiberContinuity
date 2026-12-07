import {createRecoveryClient, parseArchive, isSafePreflight, MAX_ARCHIVE_JSON_BYTES, publicRecoverySummary, type RecoveryArchive} from '@fibercontinuity/browser-sdk';
const client=createRecoveryClient();
const input=document.querySelector<HTMLInputElement>('#password')!;
const file=document.querySelector<HTMLInputElement>('#file')!;
const status=document.querySelector<HTMLElement>('#status')!;
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('button'));
let archive:RecoveryArchive|undefined, busy=false, approved=false;
function refresh(){buttons.forEach(b=>b.disabled=busy||(b.id==='restore'&&!approved)||(b.id==='preflight'&&!archive));input.disabled=busy;file.disabled=busy;}
async function run(task:()=>Promise<void>){if(busy)return;busy=true;approved=false;refresh();try{await task();}catch{status.textContent='Operation blocked or failed.';}finally{busy=false;refresh();}}
function click(id:string, task:()=>Promise<void>){document.querySelector<HTMLButtonElement>(`#${id}`)!.onclick=()=>void run(task);}
input.oninput=()=>{approved=false;refresh();};
click('backup',async()=>{archive=await client.createBackup(input.value);const url=URL.createObjectURL(new Blob([JSON.stringify(archive)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='simulation.fcr.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status.textContent='Archive created.';});
click('loss',async()=>{if(!confirm('Clear synthetic records only?'))return;client.simulateLoss();status.textContent='Synthetic state cleared.';});
file.onchange=()=>{const selected=file.files?.[0];file.value='';if(!selected)return;archive=undefined;void run(async()=>{if(selected.size>MAX_ARCHIVE_JSON_BYTES)throw Error('Too large');archive=parseArchive(await selected.text());status.textContent='Archive loaded; authentication pending.';});};
click('preflight',async()=>{if(!archive)return;approved=isSafePreflight(await client.preflight(archive,input.value));status.textContent=approved?'Preflight passed. Confirm restore.':'Preflight blocked.';});
click('restore',async()=>{if(!archive)return;const report=await client.restore(archive,input.value);status.textContent=JSON.stringify(publicRecoverySummary(report,client.support),null,2);});
refresh();
