// Opt-in, local encrypted reader invitation. Never saves a writer token,
// Fiber private key, recovery archive, password, or plaintext snapshot.
import { parseInvitation, type Invite } from './protocol.js';
import { expiryValid, LINK_TTL_MS } from './reliability.js';
const enc=new TextEncoder(), dec=new TextDecoder();
const b64=(b:Uint8Array)=>btoa(String.fromCharCode(...b));
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const aad=(origin:string,expiresAt:number)=>enc.encode('fc-companion-bookmark:v1:'+origin+':'+expiresAt);
const random=(n:number)=>crypto.getRandomValues(new Uint8Array(n));
export type Bookmark = {v:1; expiresAt:number; salt:string; iv:string; data:string};
async function derive(password:string,salt:Uint8Array<ArrayBuffer>){
  if(password.length<12||password.length>128)throw Error('Use a local passphrase of 12–128 characters.');
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600_000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
/** `slack` widens the local expiry pre-check while this device's clock offset is unknown; the relay always decides. */
export const CLOCK_SLACK_MS=24*60*60_000;
const inWindow=(e:unknown,now:number,slack:number)=>typeof e==='number'&&Number.isSafeInteger(e)&&(slack?Math.abs(e-now)<=slack+LINK_TTL_MS:expiryValid(e,now));
export function inspectBookmark(raw:string,now=Date.now(),slack=0):Bookmark {
  if(raw.length>4096)throw Error('Invalid saved link');
  const b=JSON.parse(raw) as Bookmark;
  if(!b||b.v!==1||!inWindow(b.expiresAt,now,slack)||typeof b.salt!=='string'||typeof b.iv!=='string'||typeof b.data!=='string'||
     !/^[A-Za-z0-9+/]{22}==$/.test(b.salt)||!/^[A-Za-z0-9+/]{16}$/.test(b.iv)||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.data)||b.data.length>2048)throw Error('Saved link is invalid or expired.');
  return b;
}
export async function saveBookmark(inv:Invite,expiresAt:number,password:string,origin:string,now=Date.now()):Promise<string>{
  if(!expiryValid(expiresAt,now))throw Error('Link expired.');
  const fragment='fc-sync='+inv.id+'.'+inv.readToken+'.'+inv.key;
  parseInvitation(fragment);
  const salt=random(16),iv=random(12);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(origin,expiresAt)},await derive(password,salt),enc.encode(fragment));
  return JSON.stringify({v:1,expiresAt,salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(data))} satisfies Bookmark);
}
export async function unlockBookmark(raw:string,password:string,origin:string,now=Date.now(),slack=0):Promise<{fragment:string;expiresAt:number}>{
  const b=inspectBookmark(raw,now,slack);
  try{
    const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(b.iv),additionalData:aad(origin,b.expiresAt)},await derive(password,bytes(b.salt)),bytes(b.data));
    const fragment=dec.decode(plaintext);parseInvitation(fragment);
    return {fragment,expiresAt:b.expiresAt};
  }catch{throw Error('Could not unlock saved link. Check the passphrase and expiry.');}
}
