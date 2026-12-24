import type { RelayClock } from './clock.js';
export type WalletView = {
  observedAt: string;
  address: string;
  capacityCKB: string | null;
  balanceObservedAt: string | null;
  balanceState: 'idle' | 'fresh' | 'unavailable';
  /** Whether the source page was in the foreground when it published. Older sources omit it. */
  source?: 'active' | 'background';
  node: { id:string; capturedAt:string; running:boolean; channels:number|null; payments:number|null; invoices:number|null } | null;
};
export type Envelope = {v:1; seq:number; iv:string; data:string};
export type Invite = {id:string; readToken:string; key:string};
export type Primary = Invite & {writeToken:string; expiresAt:number; seq:number};
const hex = (b:Uint8Array) => Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const random = (n:number) => hex(crypto.getRandomValues(new Uint8Array(n)));
function unhex(s:string) { if(!/^[a-f0-9]{64}$/.test(s))throw Error('Invalid key'); return Uint8Array.from(s.match(/../g)!,x=>parseInt(x,16)); }
const encode = (b:Uint8Array) => btoa(String.fromCharCode(...b));
const decode = (s:string) => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const utf8 = (s:string) => new TextEncoder().encode(s);
const aad = (id:string, seq:number) => utf8(`fiber-continuity:wallet-view:1:${id}:${seq}`);
const importKey = (key:string) => crypto.subtle.importKey('raw',unhex(key),'AES-GCM',false,['encrypt','decrypt']);
const stamp = (s:unknown):s is string => typeof s==='string' && s.length<=32 && Number.isFinite(Date.parse(s));
const count = (x:unknown) => x===null || (typeof x==='number' && Number.isSafeInteger(x) && x>=0);
export function validateView(value:unknown): WalletView {
  const v=value as WalletView;
  if(!v || !stamp(v.observedAt) || typeof v.address!=='string' || v.address.length>1023 || (v.address!=='' && !/^ckt1[a-z0-9]+$/.test(v.address)) ||
    !['idle','fresh','unavailable'].includes(v.balanceState) || (v.capacityCKB!==null && (typeof v.capacityCKB!=='string'||!/^\d{1,30}\.\d{8}$/.test(v.capacityCKB))) ||
    (v.balanceObservedAt!==null && !stamp(v.balanceObservedAt)) || (v.balanceState==='fresh' && (v.capacityCKB===null || !v.balanceObservedAt || !v.address)) || (v.balanceState!=='fresh' && v.capacityCKB!==null) || (v.source!==undefined && v.source!=='active' && v.source!=='background'))throw Error('Invalid wallet snapshot');
  const n=v.node;
  if(n!==null && (!n || typeof n.id!=='string' || !n.id || n.id.length>200 || !stamp(n.capturedAt) || typeof n.running!=='boolean' || !count(n.channels) || !count(n.payments) || !count(n.invoices)))throw Error('Invalid node observation');
  // Explicit projection: arbitrary fields (including keys) never leave this module.
  return {observedAt:v.observedAt,address:v.address,capacityCKB:v.capacityCKB,balanceObservedAt:v.balanceObservedAt,balanceState:v.balanceState,...(v.source?{source:v.source}:{}),node:n?{id:n.id,capturedAt:n.capturedAt,running:n.running,channels:n.channels,payments:n.payments,invoices:n.invoices}:null};
}
export function newPrimary():Primary {return {id:random(16),readToken:random(32),writeToken:random(32),key:random(32),expiresAt:0,seq:0};}
export async function readHash(inv:Invite) {return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8(inv.readToken))));}
export function invitation(inv:Invite, base:string) {const url=new URL(base);url.hash=`fc-sync=${inv.id}.${inv.readToken}.${inv.key}`;return url.href;}
export function parseInvitation(input:string):Invite {const value=input.trim(); const match=value.match(/(?:^|#)fc-sync=([a-f0-9]{32})\.([a-f0-9]{64})\.([a-f0-9]{64})$/);if(!match || value.length>4096)throw Error('Invalid pairing link');return {id:match[1],readToken:match[2],key:match[3]};}
export async function seal(inv:Invite,seq:number,view:WalletView):Promise<Envelope>{if(!Number.isSafeInteger(seq)||seq<1||seq>0xffffffff)throw Error('Invalid sequence');const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(inv.id,seq)},await importKey(inv.key),utf8(JSON.stringify(validateView(view))));return {v:1,seq,iv:encode(iv),data:encode(new Uint8Array(data))};}
export async function openEnvelope(inv:Invite,e:Envelope,accepted:number):Promise<WalletView>{if(!e||e.v!==1||!Number.isSafeInteger(e.seq)||e.seq<=accepted||e.seq>0xffffffff||typeof e.iv!=='string'||e.iv.length!==16||typeof e.data!=='string'||e.data.length>24000)throw Error('Invalid or replayed snapshot');const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(e.iv),additionalData:aad(inv.id,e.seq)},await importKey(inv.key),decode(e.data));return validateView(JSON.parse(new TextDecoder().decode(bytes)));}
export class RelayError extends Error {constructor(public status:number,message:string,public code?:string){super(message);}}
export type RelayReply = {expiresAt?:number; envelope?:Envelope|null; ok?:boolean; now?:number; seq?:number; /** Relay time of the last read by a companion. */ seenAt?:number|null};
export type RelayOptions = {endpoint?:string; clock?:RelayClock; fetcher?:typeof fetch};
/** AbortSignal.any/timeout are missing in some still-common mobile browsers. */
export function deadline(ms:number,...signals:(AbortSignal|undefined)[]):{signal:AbortSignal;done:()=>void} {
  const c=new AbortController();const stop=()=>c.abort();const timer=setTimeout(stop,ms);const live=signals.filter((x):x is AbortSignal=>!!x);
  for(const x of live){if(x.aborted)stop();else x.addEventListener('abort',stop,{once:true});}
  return {signal:c.signal,done:()=>{clearTimeout(timer);for(const x of live)x.removeEventListener('abort',stop);}};
}
export async function relay(action:string, id:string, token:string, more:Record<string,unknown>={}, signal?:AbortSignal, {endpoint='/api/sync',clock,fetcher=(...a:Parameters<typeof fetch>)=>fetch(...a)}:RelayOptions={}):Promise<RelayReply> {
  const limit=deadline(9000,signal);const sentAt=Date.now();
  try{
    const res=await fetcher(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,id,token,...more}),cache:'no-store',signal:limit.signal});
    const receivedAt=Date.now();
    let body;try{body=await res.json();}catch{throw new RelayError(res.ok?502:res.status,'Relay returned an unreadable reply.');}
    clock?.observe(body?.now,sentAt,receivedAt);
    if(!res.ok){
      const code=typeof body?.code==='string'&&/^RELAY_[A-Z_]{3,40}$/.test(body.code)?body.code:undefined;
      throw new RelayError(res.status,res.status===429?'Too many requests from this network; try again in a minute.':res.status===404?'Link expired or revoked.':res.status===503?`Device pairing is temporarily unavailable${code?` (${code})`:''}. Your wallet view still works.`:'Relay request failed.',code);
    }
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid relay response');
    return body;
  }finally{limit.done();}
}
