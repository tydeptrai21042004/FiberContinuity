import { createElement as h, useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { isSafePreflight, MAX_ARCHIVE_JSON_BYTES, parseArchive, publicRecoverySummary } from '../dist/sdk/index.js';

/** Drop-in UI. The host owns the client and its lifecycle; remount when replacing it. */
export function FiberRecoveryPanel({client}) {
  const [password, setPassword] = useState('');
  const [archive, setArchive] = useState(null);
  const [approved, setApproved] = useState(false);
  const [status, setStatus] = useState('Ready.');
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const enabled = client.support.recoveryEnabled;
  const run = async task => {
    if (lock.current || !enabled) return;
    lock.current = true; setBusy(true); setApproved(false); setSummary(null);
    try { await task(); } catch { setStatus('Operation blocked or failed. No success is claimed; consult the host recovery procedure.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const download = () => {
    if (!archive) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(archive)], {type:'application/json'}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'fiber-recovery.fcr.json';
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  return h('section', {'aria-label':'Fiber recovery'},
    h('h2', null, 'Fiber recovery'),
    h('p', null, `${client.support.mode}: ${client.support.reason}`),
    h('label', null, 'Archive password ', h('input', {type:'password', autoComplete:'new-password', value:password, disabled:busy || !enabled,
      onChange:e=>{setPassword(e.target.value);setApproved(false);setSummary(null);}})),
    h('p', null, h('button', {disabled:busy || !enabled || password.length<12, onClick:()=>run(async()=>{
      setArchive(await client.createBackup(password)); setStatus('Encrypted archive created. Download before simulating loss.');
    })}, 'Create backup'), ' ', h('button', {disabled:busy || !archive || !enabled,onClick:download}, 'Download archive')),
    h('label', null,'Import encrypted archive ', h('input',{type:'file', accept:'.json,application/json', disabled:busy || !enabled,
      onChange:e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setArchive(null);void run(async()=>{
        if(file.size>MAX_ARCHIVE_JSON_BYTES)throw Error('Archive too large');setArchive(parseArchive(await file.text()));setStatus('Archive loaded; authentication pending.');
      });}})),
    h('p',null,h('button',{disabled:busy || !enabled || !archive || !password,onClick:()=>run(async()=>{
      const pre=await client.preflight(archive,password);const safe=isSafePreflight(pre);setApproved(safe);setStatus(safe?'Preflight passed. Confirm restore explicitly.':'Preflight blocked.');
    })},'Validate target')),
    h('p',null,h('button',{disabled:busy || !enabled || !approved,onClick:()=>run(async()=>{
      const report=await client.restore(archive,password);setSummary(publicRecoverySummary(report,client.support));setStatus(`Recovery result: ${report.overall}.`);
    })},'Confirm restore')),
    h('p', {role:'status','aria-live':'polite'},busy?'Working…':status),
    summary && h('pre',null,JSON.stringify(summary,null,2)));
}

/** Live state of a companion made with createSyncCompanion(). The host owns and closes the companion. */
export function useCompanion(companion) {
  return useSyncExternalStore(useCallback(notify => companion.subscribe(notify), [companion]), companion.state, companion.state);
}
const LABEL = {connecting:'Connecting…', synced:'Live', 'source-background':'Live · source in background', 'source-stale':'Source is not updating', offline:'Offline, retrying…', ended:'Link expired or revoked'};
/** Minimal read-only wallet view. The balance is hidden whenever it is too old to trust. */
export function CompanionView({companion}) {
  const {status, view} = useCompanion(companion);
  return h('section', {'aria-label':'Companion wallet view'},
    h('p', {role:'status', 'data-status':status}, LABEL[status]),
    h('p', {'data-balance':''}, view?.balanceState === 'fresh' && view.capacityCKB !== null ? `${view.capacityCKB} CKB` : '—'),
    view?.address ? h('code', {style:{overflowWrap:'anywhere'}}, view.address) : null);
}
