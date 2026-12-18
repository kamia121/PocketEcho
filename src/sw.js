const home=self.registration.scope
const prefix='pocketecho:'+home+':',key=prefix+id
const path=name=>new URL(name,home).href
const all=entries.reduce((n,e)=>n+e.size,0)
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
const valid=async (data,e)=>data.byteLength===e.size&&await digest(data)===e.sum
async function install(){
 const cache=await caches.open(key)
 const old=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==key)
 const clients=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>c.url.startsWith(home))
 const notify=(label,done)=>clients.forEach(c=>c.postMessage({kind:'pe-save',home,label,done,total:all}))
 // Copy verified bytes, never a stream tied to another cache entry.
 const save=(e,data,res)=>cache.put(path(e.name),new Response(data,{headers:{
  'Content-Type':res.headers.get('Content-Type')||'application/octet-stream','X-PE-SHA':e.sum
 }}))
 let done=0
 for(const e of entries){
  const label=e.name.endsWith('.onnx')?'Saving models':'Saving app'
  notify(label,done)
  let saved=false
  for(const k of [key,...old]){
   try{
    const res=await (await caches.open(k)).match(path(e.name))
    if(!res?.ok)continue
    const data=await res.arrayBuffer()
    if(!await valid(data,e))continue
    if(k!==key)await save(e,data,res)
   }catch{
    // An interrupted read or copy can still recover via a verified download.
    continue
   }
   saved=true;break
  }
  if(!saved)for(let attempt=0;attempt<3;attempt++){
   try{
    const res=await fetch(path(e.url),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)})
    if(!res.ok)throw Error('Download failed')
    const data=await res.arrayBuffer()
    if(!await valid(data,e))throw Error('Integrity check failed')
    await save(e,data,res)
    break
   }catch(err){
    if(attempt===2){notify('Could not save '+e.name,done);throw err}
    await new Promise(r=>setTimeout(r,1000*(attempt+1)))
   }
  }
  done+=e.size;notify(label,done)
 }
}
self.oninstall=e=>e.waitUntil(install())
self.onactivate=e=>e.waitUntil((async()=>{
 await self.clients.claim()
 // Cache creation order includes interrupted installs and reused builds.
 // Record activation separately. On the first upgrade from a legacy worker
 // we cannot identify its cache, so defer cleanup for one activation.
 const marker='pocketecho-active:'+home
 try{
  const state=await caches.open(marker)
  const previous=await (await state.match(home))?.text()
  await state.put(home,new Response(key))
  const names=await caches.keys()
  if(!previous?.startsWith(prefix)||previous===key||!names.includes(previous))return
  for(const k of names)if(k.startsWith(prefix)&&k!==key&&k!==previous)await caches.delete(k)
 }catch{
  // Avoid trusting a stale marker after a failed write. Cleanup is optional.
  await caches.delete(marker).catch(()=>{})
 }
})())
self.onmessage=e=>{
 if(e.data==='activate')e.waitUntil(self.skipWaiting())
 if(e.data==='status')e.ports[0].postMessage({key,entries,all})
}
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||!url.href.startsWith(home))return
 url.search='';url.hash=''
 const target=url.href===home?path('index.html'):url.href
 if(entries.some(x=>path(x.name)===target))e.respondWith(caches.open(key).then(async c=>await c.match(target)||Response.error()))
}
