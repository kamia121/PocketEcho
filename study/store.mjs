export const pattern=/^PE-[A-F0-9]{12}$/
const bytes=x=>new TextEncoder().encode(JSON.stringify(x))
const b64=x=>btoa(String.fromCharCode(...new Uint8Array(x)))
const check=s=>String(parseInt(s,16)%97).padStart(2,'0')
export function validCode(v){return pattern.test(v)&&v.slice(-2)===check(v.slice(3,-2))}
export function code(){
 const s=Array.from(crypto.getRandomValues(new Uint8Array(5)),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()
 return 'PE-'+s+check(s)
}
export async function keyFor(build){
 return crypto.subtle.importKey('spki',Uint8Array.from(atob(build.publicKey),c=>c.charCodeAt(0)),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt'])
}
export async function seal(pub,meta,record){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt'])
 const key=await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,await crypto.subtle.exportKey('raw',k))
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(meta)},k,bytes(record))
 return {meta,key:b64(key),iv:b64(iv),data:b64(data)}
}
export function openDB(){
 return new Promise((ok,fail)=>{
   const req=indexedDB.open('PocketEchoBlindedRehearsal',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('arms',{keyPath:'slot'})
   req.onsuccess=()=>ok(req.result)
   req.onerror=req.onblocked=()=>fail(Error('storage'))
 })
}
export function all(db){
 return new Promise((ok,fail)=>{
   const tx=db.transaction('arms'),r=tx.objectStore('arms').getAll()
   tx.oncomplete=()=>ok(r.result)
   tx.onabort=()=>fail(Error('storage'))
 })
}
export function write(db,row,finish=false){
 return new Promise((ok,fail)=>{
  const tx=db.transaction('arms','readwrite'),store=tx.objectStore('arms')
  let why='storage'
  tx.oncomplete=()=>ok()
  tx.onabort=()=>fail(Error(why))
  const r=store.get(row.slot)
  r.onsuccess=()=>{
   const past=r.result
   if((!finish&&past)||(finish&&(!past||past.meta.state!=='started'||past.meta.id!==row.meta.id))){
     why='duplicate';tx.abort();return
   }
   store.put(row)
  }
 })
}
