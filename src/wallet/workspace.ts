import { BOOKMARK_KEY, expiryValid, freshSnapshot, HIDDEN_POLL_MS, LINK_TTL_MS, MAX_LINKS, ownInvitation, POLL_MS, PUBLISH_MS, retryDelay, staleLimit } from '../sync/reliability.js';
import { CLOCK_SLACK_MS, inspectBookmark, saveBookmark, unlockBookmark } from '../sync/bookmark.js';
import { drawInviteQr } from '../sync/qr.js';
import { ago, amountChange, splitAmount } from './amount.js';
import { RelayClock } from '../sync/clock.js';
import { startTicker } from '../sync/ticker.js';
import { SOURCE_KEY, SourceVault } from '../sync/source-vault.js';
import { decodeObservation, isFreshObservation } from './observation.js';
import { deadline, invitation, newPrimary, openEnvelope, parseInvitation, readHash, relay as relayRequest, RelayError, seal, type Invite, type Primary, type WalletView, type Envelope } from '../sync/protocol.js';
export type NodeView = WalletView['node'];
export interface WalletOptions { defaultAddress:string; initialInvitation?:string; onCompanionChange?:(active:boolean)=>void; getNode:()=>NodeView; navigate:(view:'protect'|'recover'|'real-testnet'|'overview')=>void; }
const BALANCE_MS=15000;
const blank=():WalletView=>({observedAt:new Date().toISOString(),address:'',capacityCKB:null,balanceObservedAt:null,balanceState:'idle',node:null});
export const SEEN_NOW_MS=25_000;
/** Heartbeat for links that nobody is viewing. Attempts run every 4 s, so 11 s means every 12 s: safely inside the 16 s stale limit. */
export const IDLE_PUBLISH_MS=11_000;
/** A new link stays on the fast heartbeat, so "Viewing now" appears soon after a scan. */
const NEW_LINK_MS=2*60_000;
const fmt=(s:string|null)=>s?new Date(s).toLocaleTimeString():'Not yet observed';
export function mountWallet(root:HTMLElement, options:WalletOptions):()=>void {
  root.innerHTML=`<div class="fw-page">
    <div class="fw-heading"><div class="fw-intro"><div class="fw-kicker"><span class="fw-dot"></span> TESTNET · READ-ONLY SYNC</div><h1>Your wallet, everywhere.</h1><p>Follow your wallet on another device without copying its private keys.</p></div><span class="fw-role" data-el="role">Primary view</span></div>
    <div class="fw-grid fw-top"><section class="fw-hero" aria-label="Wallet overview"><div class="fw-hero-top"><span>Observed on-chain capacity</span><span class="fw-network">CKB TESTNET</span></div><div class="fw-balance" data-el="balance" aria-label="Observed capacity">—</div><div class="fw-sub" data-el="balanceState">Choose a public address to begin.</div><div class="fw-hero-bottom"><div><span>Last balance observation</span><strong data-el="observed">Not yet observed</strong></div><div><span>Connection</span><strong data-el="connection">Not paired</strong></div></div></section>
    <section class="fw-card fw-changes" data-el="changesCard" hidden><h2>Recent changes</h2><p class="fw-small">Seen by this page since it was opened. Not a transaction history.</p><ol data-el="changes"></ol></section><section class="fw-card fw-source"><div class="fw-kicker">01 / WALLET SOURCE</div><h2>Watch a wallet</h2><p>Read-only public CKB Testnet address. No signing or payment permissions.</p><label for="fw-address">Public Testnet address</label><div class="fw-input-row"><input id="fw-address" data-el="addressInput" placeholder="ckt1…" autocomplete="off" spellcheck="false" maxlength="1023"><button data-act="watch" class="fw-primary">Watch</button></div><button data-act="sample" class="fw-textbtn">Use public test address</button><button data-act="refresh" class="fw-textbtn">Refresh observation</button><p class="fw-small">Address is sent to the Testnet observation API. It is not proof of control of a Fiber node.</p><div class="fw-address" data-el="address">No address selected</div></section></div>
    <div class="fw-section-title fw-connect-title"><div><div class="fw-kicker">02 / CONNECT</div><h2>Connected devices</h2></div><span class="fw-muted" data-el="deviceCount">0 shared links</span></div>
    <div class="fw-grid fw-connect"><section class="fw-card fw-share"><div class="fw-icon" aria-hidden="true">↗</div><h3>Share this wallet view</h3><p class="fw-warn" role="alert" data-el="health" hidden></p><p>Create a private link, then open it on your phone or computer. Each link expires after 30 minutes and can be revoked.</p><label for="fw-device-name">Link label</label><div class="fw-input-row"><input id="fw-device-name" data-el="name" maxlength="40" placeholder="My phone"><button data-act="pair" class="fw-primary">Create link</button></div><div data-el="links" class="fw-links"></div><button data-act="revoke-all" hidden>Revoke all links</button><details class="fw-bookmark" data-el="vault"><summary>Keep my links after a page reload</summary><p class="fw-small">Optional. Encrypts the ability to update and revoke these links with a local passphrase, on this browser only. Without it, reloading or closing this page revokes the links. Do not use a wallet password.</p><label for="fw-source-pass">Local passphrase (12–128 characters)</label><input id="fw-source-pass" data-el="sourcePass" type="password" autocomplete="new-password" maxlength="128"><div class="fw-input-row"><button data-act="protect-links">Protect links</button><button data-act="restore">Restore my links</button><button data-act="forget-source">Forget</button></div><p class="fw-small" data-el="sourceStatus"></p></details><p class="fw-small">Anyone with the complete link can read this view. Share privately; create a separate link for each device.</p></section>
    <section class="fw-card fw-join-card"><div class="fw-icon" aria-hidden="true">↙</div><h3 data-el="joinTitle">Join from another device</h3><p data-el="joinText">Paste a private link created on the source device. This device will receive encrypted snapshots, not keys or recovery data.</p><label for="fw-invite" class="fw-invite-field">Private pairing link</label><input id="fw-invite" class="fw-invite-field" data-el="invite" type="password" autocomplete="off" spellcheck="false" placeholder="Paste your private link"><div class="fw-input-row fw-join"><button data-act="join" class="fw-primary">Connect device</button><button data-act="decline" hidden>Not now</button><button data-act="leave" hidden>Disconnect</button></div><p class="fw-small" data-el="syncDetail">Updates are checked every few seconds while the source stays open.</p><button data-act="retry" hidden>Retry connection now</button><details class="fw-bookmark" data-el="bookmark"><summary>Remember this companion on this browser</summary><p class="fw-small">Optional. Encrypt the read-only invitation with a local passphrase. The link still expires after 30 minutes; the source must stay online. Do not use a wallet password.</p><label for="fw-local-pass">Local passphrase (12–128 characters)</label><input id="fw-local-pass" data-el="bookmarkPass" type="password" autocomplete="new-password" maxlength="128"><div class="fw-input-row"><button data-act="remember">Save encrypted link</button><button data-act="resume">Unlock saved link</button><button data-act="forget">Forget saved link</button></div><p class="fw-small" data-el="bookmarkStatus"></p></details></section></div>
    <div class="fw-section-title fw-tools"><div><div class="fw-kicker">03 / CONTINUITY</div><h2>Protect and inspect</h2></div></div><div class="fw-actions fw-tools"><button data-act="real-testnet"><span aria-hidden="true">◎</span><strong>Fiber node</strong><small>Actual Testnet WASM lab</small></button><button data-act="protect"><span aria-hidden="true">◇</span><strong>Backup tools</strong><small>Reference recovery workflow</small></button><button data-act="recover"><span aria-hidden="true">↺</span><strong>Restore tools</strong><small>Safety-checked reference flow</small></button><button data-act="overview"><span aria-hidden="true">≡</span><strong>Advanced tools</strong><small>Evidence and developer lab</small></button></div>
    <section class="fw-card fw-node"><div><div class="fw-kicker">FIBER NODE OBSERVATION</div><h3 data-el="nodeStatus">No node observed</h3><p data-el="nodeId">Start a dedicated Testnet node in the Fiber lab to publish its observed metadata.</p><p class="fw-small" data-el="nodeTime"></p></div><div class="fw-metrics"><div><span>Channels</span><strong data-el="channels">—</strong></div><div><span>Payments</span><strong data-el="payments">—</strong></div><div><span>Invoices</span><strong data-el="invoices">—</strong></div></div></section>
    <div class="fw-notice" role="status" aria-live="polite" data-el="notice">Ready. No private keys, passwords or archives are sent by synchronization.</div><p class="fw-foot">Experimental Testnet only. No simultaneous node activation, signing, automatic failover or channel-state migration. Source and companion must remain online for fresh updates.</p>
  </div>`;
  const el=<T extends HTMLElement=HTMLElement>(name:string)=>root.querySelector<T>(`[data-el="${name}"]`)!;
  const button=(name:string)=>root.querySelector<HTMLButtonElement>(`[data-act="${name}"]`)!;
  const text=(name:string,v:string)=>{el(name).textContent=v;};
  const addressInput=el<HTMLInputElement>('addressInput'), nameInput=el<HTMLInputElement>('name'), inviteInput=el<HTMLInputElement>('invite');
  let alive=true, view=blank(), reader:Invite|null=null, accepted=0, lastFresh=0, connection='Not paired', busy=false, polling=false, publishing=false, observing=false;
  let acceptedEnvelope:Envelope|null=null, invited=false;
  const page=root.querySelector<HTMLElement>('.fw-page')!, joinText=el('joinText').textContent!;
  /** Latest balance per address, to list changes. Kept in memory only. */
  let previous:{address:string;amount:string}|null=null;
  function noteBalance(){
    if(view.balanceState!=='fresh'||view.capacityCKB===null)return;
    if(previous?.address===view.address&&previous.amount!==view.capacityCKB){
      const item=document.createElement('li'), change=document.createElement('strong'), when=document.createElement('time');
      change.textContent=amountChange(previous.amount,view.capacityCKB)+' CKB';change.dataset.down=String(change.textContent.startsWith('−'));when.textContent=fmt(view.balanceObservedAt);
      item.append(change,when);const list=el('changes');list.prepend(item);while(list.children.length>5)list.lastElementChild!.remove();
    }else if(previous?.address!==view.address)el('changes').replaceChildren();
    previous={address:view.address,amount:view.capacityCKB};
  }
  let watchGeneration=0, readerGeneration=0, lastObserve=0, lastPublish=0, lastPoll=0, readerExpires=0, nextPoll=0, pollFailures=0, rateWaitUntil=0;
  type LinkItem={session:Primary;label:string;state:string;row:HTMLElement;status:HTMLElement;failures:number;nextAttempt:number;seenAt:number|null;clear:()=>void};
  const sessions=new Map<string,LinkItem>();
  const abort=new AbortController();
  const clock=new RelayClock();
  let netAbort=new AbortController(), repoll=false, publishAgain=false;
  let vault:SourceVault|null=null, releaseSource:(()=>void)|null=null, saving:Promise<void>=Promise.resolve();
  const relay=(action:string,id:string,token:string,more:Record<string,unknown>={},signal:AbortSignal=abort.signal)=>relayRequest(action,id,token,more,signal,{clock});
  // Node observations are stamped by this device; convert them to the shared relay time.
  const observedNode=():NodeView=>{const n=options.getNode();return n?{...n,capturedAt:new Date(Date.parse(n.capturedAt)+clock.offsetMs).toISOString()}:null;};
  let noticeTimer=0;
  /** Results of an action float into view for a few seconds; `quiet` is for routine updates. */
  const notify=(message:string,quiet=false)=>{if(!alive)return;text('notice',message);if(quiet)return;el('notice').classList.add('is-new');clearTimeout(noticeTimer);noticeTimer=window.setTimeout(()=>{if(alive)el('notice').classList.remove('is-new');},7000);};
  const error=(e:unknown)=>e instanceof Error?e.message:'Unexpected error';
  const bookmarkPass=el<HTMLInputElement>('bookmarkPass');
  function clearBookmark(){try{localStorage.removeItem(BOOKMARK_KEY);}catch{/* Storage may be unavailable */}}
  function savedBookmark():string|null {try{const raw=localStorage.getItem(BOOKMARK_KEY);if(!raw)return null;inspectBookmark(raw,clock.now(),clock.synced?0:CLOCK_SLACK_MS);return raw;}catch{clearBookmark();return null;}}
  let hasBookmark=!!savedBookmark();
  function forgetBookmark(){clearBookmark();hasBookmark=false;bookmarkPass.value='';}
  function removeLink(item:LinkItem){item.clear();item.row.remove();sessions.delete(item.session.id);persist();}
  function pruneLinks(){for(const item of sessions.values())if(item.session.expiresAt<=clock.now())removeLink(item);}
  function updateBookmark(){text('bookmarkStatus',hasBookmark?'Encrypted link stored on this browser only.':'No saved companion link.');button('remember').disabled=busy||!reader||!expiryValid(readerExpires,clock.now());button('resume').disabled=busy||!!reader||sessions.size>0||!hasBookmark;button('forget').disabled=busy||!hasBookmark;}
  // --- opt-in persistence of the source's links ---
  function savedSource():string|null{try{return localStorage.getItem(SOURCE_KEY);}catch{return null;}}
  let hasSource=!!savedSource();
  function clearSource(){try{localStorage.removeItem(SOURCE_KEY);}catch{/* storage unavailable */}hasSource=false;}
  function persist(){
    if(!vault)return;const v=vault;
    saving=saving.then(async()=>{if(!alive||vault!==v)return;if(!sessions.size){clearSource();return;}
      const raw=await v.seal({address:view.address,links:[...sessions.values()].map(i=>({session:i.session,label:i.label}))});
      if(alive&&vault===v&&sessions.size){localStorage.setItem(SOURCE_KEY,raw);hasSource=true;}
    }).catch(()=>{notify('Could not save the protected links in this browser.');});
  }
  /** Two tabs publishing the same links would fight over sequence numbers. */
  function claimSource():Promise<boolean>{
    if(releaseSource||!navigator.locks?.request)return Promise.resolve(true);
    return new Promise(resolve=>{navigator.locks.request('fc-sync-source',{ifAvailable:true},lock=>{if(!lock){resolve(false);return;}return new Promise<void>(free=>{releaseSource=free;resolve(true);});}).catch(()=>resolve(true));});
  }
  const sourcePass=el<HTMLInputElement>('sourcePass');
  async function protect(){if(!sessions.size)throw Error('Create a link first.');const pass=sourcePass.value;sourcePass.value='';const opened=await SourceVault.open(pass,location.origin);if(!alive)return;if(!await claimSource())throw Error('Another tab is already sharing protected links.');vault=opened;persist();await saving;if(!hasSource)throw Error('Browser storage unavailable. Links are not protected.');notify('Links protected. After a reload, enter the same passphrase to continue sharing.');}
  async function restoreSource(){
    const raw=savedSource();if(!raw){hasSource=false;throw Error('No saved links.');}if(reader||sessions.size)throw Error('Disconnect or revoke current links first.');
    const pass=sourcePass.value;sourcePass.value='';const opened=await SourceVault.unlock(raw,pass,location.origin);
    if(!await claimSource())throw Error('These links are already in use in another tab.');
    const found:{session:Primary;label:string}[]=[];
    for(const link of opened.state.links){
      try{const r=await relay('status',link.session.id,link.session.writeToken);if(!expiryValid(r.expiresAt,clock.now()))continue;found.push({label:link.label,session:{...link.session,expiresAt:r.expiresAt,seq:r.seq??0}});}
      catch(e){if(e instanceof RelayError&&e.status===404)continue;throw e;}
    }
    if(!alive)return;
    if(!found.length){clearSource();throw Error('The saved links have expired or were revoked. Create new ones.');}
    vault=opened.vault;for(const f of found)addLink(f.session,f.label);persist();connection='Sharing wallet view';
    if(opened.state.address&&!view.address)selectAddress(opened.state.address);
    notify(`${found.length} link${found.length===1?'':'s'} restored. Companions continue automatically.`);
  }
  /** Unprotected links could never be updated or revoked again after this page is gone. */
  function dropUnprotected(){if(vault)return;for(const {session:x} of sessions.values())void fetch('/api/sync',{method:'POST',keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify({action:'revoke',id:x.id,token:x.writeToken})}).catch(()=>{});}
  function updateSource(){text('sourceStatus',vault&&sessions.size?'Protected. These links survive a reload of this page.':hasSource?'Saved links found. Enter your passphrase to restore them.':'Not protected.');button('protect-links').disabled=busy||!!reader||!!vault||!sessions.size;button('restore').disabled=busy||!!reader||sessions.size>0||!hasSource;button('forget-source').disabled=busy||!hasSource;}
  function wake(){if(!alive)return;const now=Date.now();if(reader&&now>=rateWaitUntil){nextPoll=now;void poll();}else if(!reader){lastPublish=0;void publish(true);}}
  /** After Wi-Fi/4G changes, requests on the old network hang until they time out. Drop them and start again. */
  function networkChanged(){if(!alive)return;repoll=polling;netAbort.abort();netAbort=new AbortController();wake();}

  function render(){if(!alive)return;pruneLinks();
    const companion=reader!==null;
    text('role',companion?'Companion · read only':'Primary view');text('connection',connection);
    const now=clock.now(), live=connection==='Synced'||connection==='Source in background';
    const balanceFresh=(!companion || (live && now-lastFresh<staleLimit(view.source))) && view.balanceState==='fresh' && view.balanceObservedAt!==null && isFreshObservation(view.balanceObservedAt,now);
    const amount=balanceFresh?view.capacityCKB:null;
    if(el('balance').dataset.amount!==String(amount)){el('balance').dataset.amount=String(amount);if(amount===null)text('balance','—');else{const [whole,part]=splitAmount(amount),small=document.createElement('small');small.textContent=part;const number=document.createElement('span');number.append(whole,small);el('balance').replaceChildren(number,' CKB');}}
    if(balanceFresh)noteBalance();el('changesCard').hidden=!el('changes').children.length;
    // One clear purpose per situation, instead of a page full of disabled controls.
    const inviting=invited&&!companion&&!sessions.size, returning=!companion&&!inviting&&!sessions.size&&(hasBookmark||hasSource);
    page.classList.toggle('is-inviting',inviting);page.classList.toggle('is-companion',companion);page.classList.toggle('is-returning',returning);page.classList.toggle('has-no-node',view.node===null);page.dataset.return=hasSource?'source':'companion';
    text('joinTitle',companion?'This device':inviting?'Connect this device?':'Join from another device');
    text('joinText',companion?`Read-only. The link ends in ${Math.max(0,Math.ceil((readerExpires-now)/60000))} min; then ask the source for a new one.`:inviting?'You opened a private link. This device will show the wallet balance, read-only. No keys are shared.':joinText);
    button('decline').hidden=!inviting;button('decline').disabled=busy;
    text('balanceState',view.balanceState==='idle'?'Choose a public address to begin.':balanceFresh?'Observed capacity · not spendable balance':'Balance unavailable or stale');
    text('observed',fmt(view.balanceObservedAt));text('address',view.address||'No address selected');
    const n=view.node;const nodeFresh=n!==null && isFreshObservation(n.capturedAt,now) && (!companion || (live && now-lastFresh<staleLimit(view.source)));
    text('nodeStatus',n?(!nodeFresh?'Node status stale':n.running?'Running · last observed':'Stopped · last observed'):'No node observed');
    text('nodeId',n?n.id:'Start a dedicated Testnet node in the Fiber lab to publish its observed metadata.');text('nodeTime',n?`Last observed ${fmt(n.capturedAt)} · independent of watched CKB address`:'');
    for(const k of ['channels','payments','invoices'] as const)text(k,n&&nodeFresh&&n[k]!==null?String(n[k]):'—');
    text('deviceCount',`${sessions.size} shared link${sessions.size===1?'':'s'}${sessions.size?` · ${[...sessions.values()].filter(i=>i.seenAt!==null&&now-i.seenAt<SEEN_NOW_MS).length} viewing now`:''}`);
    for(const k of ['watch','sample','pair','join','real-testnet','protect','recover','overview'])button(k).disabled=busy||(companion&&k!=='join');
    button('join').disabled=busy||companion||sessions.size>0;button('pair').disabled=busy||companion||sessions.size>=MAX_LINKS;button('watch').disabled=busy||companion;button('sample').disabled=busy||companion;
    button('refresh').hidden=!view.address;button('refresh').disabled=busy||companion||observing||!view.address;button('revoke-all').hidden=!sessions.size;button('revoke-all').disabled=busy;button('retry').hidden=!companion||live;button('retry').disabled=busy||polling||Date.now()<rateWaitUntil;updateBookmark();updateSource();button('leave').hidden=!companion;button('leave').disabled=busy;addressInput.disabled=companion||busy;nameInput.disabled=companion||busy;inviteInput.disabled=companion||busy||sessions.size>0;
    for(const item of sessions.values()){const remaining=Math.max(0,Math.ceil((item.session.expiresAt-now)/60000));const seen=item.seenAt===null?'Not opened yet':now-item.seenAt<SEEN_NOW_MS?'Viewing now':'Last viewed '+ago(now-item.seenAt);item.row.dataset.seen=item.seenAt===null?'never':now-item.seenAt<SEEN_NOW_MS?'now':'before';item.status.textContent=remaining?`${seen} · ${item.state==='Publishing · link ready'?'':item.state+' · '}${remaining<=5?'ends in '+remaining+' min, create a new link':remaining+' min left'}`:'Expired · revoke to remove';item.row.querySelectorAll('button').forEach(b=>b.disabled=busy);}
  }
  async function observe(force=false,asked=false){if(!alive||reader||!view.address||observing||(!force&&Date.now()-lastObserve<BALANCE_MS))return;observing=true;lastObserve=Date.now();render();const generation=watchGeneration,address=view.address;
    try{const limit=deadline(30000,abort.signal,netAbort.signal), sentAt=Date.now();let res,b;try{res=await fetch('/api/wallet-observe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({address}),cache:'no-store',signal:limit.signal});const receivedAt=Date.now();b=await res.json();clock.observe(b?.now,sentAt,receivedAt);}finally{limit.done();}if(!res.ok)throw Error('Observation unavailable. Check the address and try again.');if(!alive||generation!==watchGeneration||reader)return;
      const observation=decodeObservation(b,address,clock.now());const changed=observation.capacityCKB!==view.capacityCKB;view={...view,...observation};if(changed)void publish(true);notify(observation.balanceState==='fresh'?'Public wallet observation updated.':'Testnet capacity is unavailable, incomplete or stale.',!asked);
    }catch(e){if(alive&&generation===watchGeneration&&!reader){view={...view,capacityCKB:null,balanceState:'unavailable',balanceObservedAt:null};notify('Observation unavailable. Check the address or connection and try again.',!asked);}}finally{observing=false;render();if(alive&&!reader&&generation!==watchGeneration&&view.address)void observe(true);}}
  function selectAddress(value:string){const address=value.trim();if(!/^ckt1[a-z0-9]+$/.test(address)||address.length>1023){notify('Enter a lowercase full CKB Testnet address beginning ckt1.');return;}watchGeneration++;view={...view,address,capacityCKB:null,balanceState:'idle',balanceObservedAt:null};lastObserve=0;addressInput.value=address;persist();render();void observe(true,true);}
  function currentView():WalletView {const node=observedNode();const fresh=view.balanceObservedAt&&isFreshObservation(view.balanceObservedAt,clock.now());return {...view,observedAt:clock.iso(),source:document.hidden?'background':'active',node,capacityCKB:fresh?view.capacityCKB:null,balanceState:!fresh&&view.balanceState==='fresh'?'unavailable':view.balanceState};}
  function heartbeat(item:LinkItem):number{const now=clock.now(),viewed=item.seenAt!==null&&now-item.seenAt<SEEN_NOW_MS,isNew=now-(item.session.expiresAt-LINK_TTL_MS)<NEW_LINK_MS;return viewed||isNew?PUBLISH_MS:IDLE_PUBLISH_MS;}
  async function publishOne(item:LinkItem,force=false){
    const s=item.session;if((Date.now()<item.nextAttempt&&!(force&&item.failures===0))||s.expiresAt<=clock.now())return;
    const signal=netAbort.signal;
    try{const e=await seal(s,++s.seq,currentView());if(!alive||!sessions.has(s.id))return;const reply=await relay('publish',s.id,s.writeToken,{envelope:e},signal);if(typeof reply.seenAt==='number')item.seenAt=reply.seenAt;item.state='Publishing · link ready';item.failures=0;item.nextAttempt=Date.now()+heartbeat(item);}
    catch(e){
      if(!alive)return;
      if(signal.aborted){item.failures=0;item.nextAttempt=0;return;}
      if(e instanceof RelayError&&e.status===404){removeLink(item);return;}
      // The relay already holds a newer number (e.g. a reply was lost): continue after it.
      if(e instanceof RelayError&&e.status===409){try{const r=await relay('status',s.id,s.writeToken);s.seq=Math.max(s.seq,r.seq??0);}catch{/* retried below */}}
      item.failures++;item.nextAttempt=Date.now()+retryDelay(item.failures,e instanceof RelayError?e.status:undefined,PUBLISH_MS);item.state='Offline · retrying';
    }}
  async function publish(force=false){
    if(publishing){publishAgain||=force;return;}if(busy||reader||!sessions.size)return;
    publishing=true;lastPublish=Date.now();
    try{pruneLinks();await Promise.allSettled([...sessions.values()].map(i=>publishOne(i,force)));}
    finally{publishing=false;render();if(publishAgain&&alive){publishAgain=false;void publish(true);}}}
  async function revokeItem(item:LinkItem){await relay('revoke',item.session.id,item.session.writeToken,{},abort.signal).catch(e=>{if(!(e instanceof RelayError&&e.status===404))throw e;});removeLink(item);}
  async function revokeAll(){const outcomes=await Promise.allSettled([...sessions.values()].map(revokeItem));const remaining=outcomes.filter(x=>x.status==='rejected').length;notify(remaining?remaining+' link(s) could not be revoked. Retry when online.':'All links revoked.');}
  function addLink(s:Primary,label:string){
    const row=document.createElement('div');row.className='fw-link';
    const heading=document.createElement('strong');heading.textContent=label;
    const status=document.createElement('small');status.textContent='Creating snapshot…';
    const controls=document.createElement('div');controls.className='fw-input-row';
    const copy=document.createElement('button');copy.textContent='Copy private link';
    const show=document.createElement('button');show.textContent='Show link';
    const qrButton=document.createElement('button');qrButton.textContent='Show QR';
    const revoke=document.createElement('button');revoke.textContent='Revoke';
    const field=document.createElement('input');field.type='password';field.readOnly=true;field.hidden=true;field.setAttribute('aria-label','Private link for '+label);field.value=invitation(s,location.origin+location.pathname);
    const canvas=document.createElement('canvas');canvas.className='fw-qr';canvas.hidden=true;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Private pairing QR for '+label);
    const clearQr=()=>{canvas.hidden=true;canvas.width=canvas.height=0;qrButton.textContent='Show QR';};
    const clear=()=>{field.value='';clearQr();};
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);notify('Private link copied. Share it only with the intended device.');}catch{field.hidden=false;field.type='text';field.select();notify('Copy the selected private link manually.');}};
    show.onclick=()=>{field.hidden=!field.hidden;field.type=field.hidden?'password':'text';show.textContent=field.hidden?'Show link':'Hide link';};
    qrButton.onclick=()=>{if(!canvas.hidden){clearQr();return;}try{drawInviteQr(canvas,field.value);canvas.hidden=false;qrButton.textContent='Hide QR';notify('Scan privately with the intended device. Anyone with this QR can read the view.');}catch{notify('Could not create QR. Copy the private link instead.');}};
    const item:LinkItem={session:s,label,state:'Creating snapshot…',row,status,failures:0,nextAttempt:0,seenAt:null,clear};
    revoke.onclick=()=>void run(async()=>{await revokeItem(item);notify('Link revoked. No further snapshots are available to that link.');});
    qrButton.className='fw-primary';
    if(typeof navigator.share==='function'){const send=document.createElement('button');send.textContent='Send…';send.onclick=()=>void navigator.share({title:'Wallet view (private link)',url:field.value}).catch(e=>{if(e?.name!=='AbortError')notify('Sharing is not available here. Copy the link instead.');});controls.append(send);}
    controls.prepend(qrButton);controls.append(copy,show,revoke);row.append(heading,status,controls,field,canvas);el('links').append(row);sessions.set(s.id,item);return item;
  }
  async function run(fn:()=>Promise<void>){if(busy||!alive)return;busy=true;render();try{await fn();}catch(e){notify(error(e));}finally{busy=false;render();}}
  async function pair(){if(reader||sessions.size>=MAX_LINKS)throw Error('Cannot create another link');if(!view.address&&!options.getNode())throw Error('Watch a public wallet or observe a Fiber node first.');const s=newPrimary();let result;try{result=await relay('create',s.id,s.writeToken,{readHash:await readHash(s)},abort.signal);}catch(e){if(alive)await relay('revoke',s.id,s.writeToken,{},abort.signal).catch(()=>{});throw e;}if(!alive)return;if(!expiryValid(result.expiresAt,clock.now()))throw Error('Relay did not return valid expiration');s.expiresAt=result.expiresAt;const item=addLink(s,nameInput.value.trim()||`Device ${sessions.size+1}`);nameInput.value='';persist();await publishOne(item);el('health').hidden=true;notify(item.state==='Publishing · link ready'?'Private link ready. Open it on the other device.':'Link created; publishing will retry.');connection='Sharing wallet view';}
  /** Say why data is old: a source that is merely in the background is not the same as one that is gone. */
  function linkState():string{
    const limit=staleLimit(view.source), old=clock.now()-lastFresh>limit||!freshSnapshot(view.observedAt,clock.now(),limit);
    if(view.source==='background')return old?'Source paused in background':'Source in background';
    return old?'Source offline / stale':'Synced';
  }
  async function join(value:string, savedExpiry?:number){if(sessions.size)throw Error('Revoke shared links before joining as companion');if(options.getNode()?.running)throw Error('Stop the local Fiber node before joining as companion.');const inv=parseInvitation(ownInvitation(value,location.origin));const result=await relay('read',inv.id,inv.readToken,{},abort.signal);if(!expiryValid(result.expiresAt,clock.now())||(savedExpiry!==undefined&&result.expiresAt!==savedExpiry))throw Error('Link expiry could not be verified.');if(!result.envelope)throw Error('Source has not published a snapshot yet. Try again.');const next=await openEnvelope(inv,result.envelope,0);if(!alive)return;readerGeneration++;watchGeneration++;if(savedExpiry===undefined&&hasBookmark)forgetBookmark();reader=inv;options.onCompanionChange?.(true);accepted=result.envelope.seq;acceptedEnvelope={...result.envelope};readerExpires=result.expiresAt;pollFailures=0;nextPoll=Date.now()+POLL_MS;rateWaitUntil=0;invited=false;view=next;lastFresh=clock.now();connection=linkState();inviteInput.value='';notify('Connected. This is a read-only companion, not another active Fiber node.');}
  function leave(){forgetBookmark();readerGeneration++;reader=null;options.onCompanionChange?.(false);accepted=0;acceptedEnvelope=null;view=blank();lastFresh=0;readerExpires=0;pollFailures=0;nextPoll=0;rateWaitUntil=0;connection='Not paired';addressInput.value='';text('syncDetail','Updates are checked every few seconds while the source stays open.');notify('Companion disconnected.');render();}
  async function poll(){if(!reader||polling||Date.now()<rateWaitUntil)return;polling=true;lastPoll=Date.now();const inv=reader,generation=readerGeneration,signal=netAbort.signal;try{
    if(!expiryValid(readerExpires,clock.now()))throw new RelayError(404,'Link expired');
    const result=await relay('read',inv.id,inv.readToken,{},signal);
    if(generation!==readerGeneration||!alive)return;
    if(result.expiresAt!==readerExpires||!expiryValid(result.expiresAt,clock.now()))throw new RelayError(404,'Link expired');
    const e=result.envelope;if(!e||e.v!==1||!Number.isSafeInteger(e.seq)||e.seq<accepted)throw Error('Relay snapshot missing or went backwards');
    if(e.seq===accepted&&(!acceptedEnvelope||e.iv!==acceptedEnvelope.iv||e.data!==acceptedEnvelope.data))throw Error('Relay changed an authenticated sequence');
    if(e.seq>accepted){const next=await openEnvelope(inv,e,accepted);if(generation!==readerGeneration||!alive)return;view=next;accepted=e.seq;acceptedEnvelope={...e};lastFresh=clock.now();}
    pollFailures=0;rateWaitUntil=0;nextPoll=Date.now()+(document.hidden?HIDDEN_POLL_MS:POLL_MS);
    connection=linkState();
    text('syncDetail',`Last authenticated update: ${fmt(new Date(lastFresh).toISOString())}`);
  }catch(e){if(generation!==readerGeneration||!alive||signal.aborted)return;if(e instanceof RelayError&&e.status===404){leave();notify('Link expired or revoked. Ask the source for a new link.');}else{pollFailures++;const status=e instanceof RelayError?e.status:undefined;nextPoll=Date.now()+retryDelay(pollFailures,status);if(status===429)rateWaitUntil=nextPoll;if(pollFailures>1||status===429){connection='Offline / retrying';notify('Sync unavailable; retrying. Cached observation may be stale.');}else connection=linkState();}}finally{polling=false;render();if(repoll&&alive){repoll=false;nextPoll=Date.now();void poll();}}}
  async function remember(){if(!reader||!expiryValid(readerExpires,clock.now()))throw Error('Connect a valid companion link first.');const generation=readerGeneration;const password=bookmarkPass.value;bookmarkPass.value='';const encrypted=await saveBookmark(reader,readerExpires,password,location.origin,clock.now());if(!alive||generation!==readerGeneration)return;try{localStorage.setItem(BOOKMARK_KEY,encrypted);}catch{throw Error('Browser storage unavailable. No link was saved.');}hasBookmark=true;notify('Encrypted read-only link saved locally. Unlock after reload with your passphrase.');}
  async function resume(){const raw=savedBookmark();if(!raw){hasBookmark=false;throw Error('No valid saved link.');}const password=bookmarkPass.value;bookmarkPass.value='';const saved=await unlockBookmark(raw,password,location.origin,clock.now(),clock.synced?0:CLOCK_SLACK_MS);try{await join(saved.fragment,saved.expiresAt);}catch(e){if(e instanceof RelayError&&e.status===404)forgetBookmark();throw e;}}
  button('protect-links').onclick=()=>void run(protect);button('restore').onclick=()=>void run(restoreSource);button('forget-source').onclick=()=>{vault=null;clearSource();releaseSource?.();releaseSource=null;render();notify('Protection removed. Links that are no longer open expire within 30 minutes.');};button('remember').onclick=()=>void run(remember);button('resume').onclick=()=>void run(resume);button('forget').onclick=()=>{forgetBookmark();render();notify('Saved link removed from this browser.');};button('revoke-all').onclick=()=>void run(revokeAll);button('retry').onclick=wake;
  button('watch').onclick=()=>selectAddress(addressInput.value);addressInput.onkeydown=e=>{if(e.key==='Enter'&&!reader&&!busy)selectAddress(addressInput.value);};button('sample').onclick=()=>selectAddress(options.defaultAddress);button('refresh').onclick=()=>void observe(true,true);button('pair').onclick=()=>void run(pair);button('join').onclick=()=>void run(()=>join(inviteInput.value));button('leave').onclick=leave;button('decline').onclick=()=>{invited=false;inviteInput.value='';render();notify('Link ignored. Nothing was connected.');};inviteInput.onkeydown=e=>{if(e.key==='Enter'&&!reader&&!busy&&!sessions.size)void run(()=>join(inviteInput.value));};
  for(const action of ['protect','recover','real-testnet','overview'] as const)button(action).onclick=()=>options.navigate(action);
  // Scrub private fragments both at first mount and on same-tab hash navigation.
  function acceptFragment(value:string){if(!value.startsWith('#fc-sync='))return;history.replaceState(history.state,'',location.pathname+location.search);if(reader||sessions.size||busy){notify('Disconnect or revoke existing links before accepting a new invitation.');return;}inviteInput.value=value;invited=true;render();window.scrollTo({top:0});notify('Private invitation loaded. Select Connect device to accept it.');}
  const onHash=()=>acceptFragment(location.hash);
  if(options.initialInvitation||location.hash.startsWith('#fc-sync='))acceptFragment(options.initialInvitation||location.hash);
  window.addEventListener('hashchange',onHash);
  const tick=()=>{if(!alive)return;if(reader){if(clock.now()>=readerExpires){leave();notify('Link expired or revoked. Ask the source for a new link.');}else if(Date.now()>=nextPoll)void poll();}else{view={...view,node:observedNode()};void observe();if(Date.now()-lastPublish>=PUBLISH_MS)void publish();if(!sessions.size)connection='Not paired';}render();};
  const stopTicker=startTicker(500,tick);
  const onHide=(e:PageTransitionEvent)=>{if(!e.persisted)dropUnprotected();};
  const network=(navigator as Navigator&{connection?:EventTarget}).connection;
  document.addEventListener('visibilitychange',wake);window.addEventListener('online',networkChanged);network?.addEventListener?.('change',networkChanged);window.addEventListener('pagehide',onHide);
  // Say that pairing is down before someone tries it. Silence (offline, older server) is not an answer.
  void (async()=>{const limit=deadline(8000,abort.signal),sentAt=Date.now();try{const res=await fetch('/api/health',{cache:'no-store',signal:limit.signal});if(res.status!==200&&res.status!==503)return;const b=await res.json();clock.observe(b?.now,sentAt);if(!alive||b?.ok!==false)return;const code=/^RELAY_[A-Z_]{3,40}$/.test(b.relay)?` (${b.relay})`:'';text('health',`Device pairing is unavailable right now${code}. Your wallet view still works.`);el('health').hidden=false;}catch{/* unknown */}finally{limit.done();}})();
  if(hasBookmark)el<HTMLDetailsElement>('bookmark').open=true;
  if(hasSource){el<HTMLDetailsElement>('vault').open=true;notify('Saved links found. Enter your passphrase to restore them.');}
  render();return()=>{dropUnprotected();alive=false;clearTimeout(noticeTimer);stopTicker();releaseSource?.();document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',networkChanged);network?.removeEventListener?.('change',networkChanged);window.removeEventListener('pagehide',onHide);window.removeEventListener('hashchange',onHash);abort.abort();netAbort.abort();for(const item of sessions.values())item.clear();root.replaceChildren();sessions.clear();reader=null;};
}
