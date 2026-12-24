/** "10250.50000000" -> ["10,250", ".50000000"]; works on text, so no precision is lost. */
export function splitAmount(value:string):[string,string]{const [whole,part='']=value.split('.');return [whole.replace(/\B(?=(\d{3})+$)/g,','),part?'.'+part:''];}
const shannons=(v:string)=>BigInt(v.replace('.',''));
/** Signed difference of two eight-decimal amounts, without trailing zeros. */
export function amountChange(from:string,to:string):string{const d=shannons(to)-shannons(from),a=(d<0n?-d:d).toString().padStart(9,'0');const [whole]=splitAmount(a.slice(0,-8)),part=a.slice(-8).replace(/0+$/,'');return (d<0n?'−':'+')+whole+(part?'.'+part:'');}
export function ago(ms:number):string{const s=Math.max(0,Math.round(ms/1000));return s<60?`${s} s ago`:`${Math.round(s/60)} min ago`;}
