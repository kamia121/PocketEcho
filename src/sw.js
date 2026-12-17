const home=self.registration.scope
const prefix='pocketecho:'+home+':',key=prefix+id
const path=name=>new URL(name,home).href
const all=entries.reduce((n,e)=>n+e.size,0)
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
async function install(){
 const cache=await caches.open(key)
 const old=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==key)
 const clients=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>c.url.startsWith(home))
 const notify=(label,done)=>clients.forEach(c=>c.postMessage({kind:'pe-save',home,label,done,total:all}))
 let done=0
 for(const e of entries){
  const label=e.name.endsWith('.onnx')?'Saving models':'Saving app'
  notify(label,done)
  let saved=false
  for(const k of [key,...old]){
   const res=await (await caches.open(k)).match(path(e.name))
   if(res&&await digest(await res.clone().arrayBuffer())===e.sum){
    if(k!==key)await cache.put(path(e.name),res)
    saved=true;break
   }
  }
  if(!saved)for(let attempt=0;attempt<3;attempt++){
   try{
    const res=await fetch(path(e.url),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)})
    if(!res.ok)throw Error('Download failed')
    const data=await res.arrayBuffer()
    if(data.byteLength!==e.size||await digest(data)!==e.sum)throw Error('Integrity check failed')
    await cache.put(path(e.name),new Response(data,{headers:{'Content-Type':res.headers.get('Content-Type')||'application/octet-stream','X-PE-SHA':e.sum}}))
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
 const old=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==key)
 for(const k of old.slice(0,-1))await caches.delete(k)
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
