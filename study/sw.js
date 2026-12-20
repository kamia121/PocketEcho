// Scope is /study/ only. No recording, case record, or local setup file is cached.
const base=self.registration.scope
const name='pe-study-v1:'+base+':'+expected
const url=n=>new URL(n,base).href
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const m=await fetch(url('build.json'),{cache:'no-store'})
 if(!m.ok)throw Error('Build metadata missing')
 const {id,...spec}=await m.clone().json()
 if(expected!==id||await sha(new TextEncoder().encode(JSON.stringify(spec)))!==id)throw Error('Build mismatch')
 const c=await caches.open(name)
 for(const [file,digest] of Object.entries(spec.hashes)){
   const remote=file.endsWith('.onnx')
   let ok=false
   for(let attempt=0;attempt<3;attempt++){
     try{
       const r=await fetch(remote?spec.source+file:url(file),{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(45000)})
       if(!r.ok||await sha(await r.clone().arrayBuffer())!==digest)throw Error('Asset check failed')
       await c.put(url(file),r)
       ok=true
       break
     }catch{await new Promise(r=>setTimeout(r,(attempt+1)*500))}
   }
   if(!ok)throw Error('Cannot install '+file)
 }
 await c.put(url('build.json'),m)
 await c.put(url('.ready'),new Response(id))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim()
 // Preserve other scopes, including the main app.
 for(const k of await caches.keys())if(k.startsWith('pe-study-v1:'+base+':')&&k!==name)await caches.delete(k)
})()))
self.onmessage=e=>{if(e.data==='study-version')e.ports[0]?.postMessage(expected)}
self.onfetch=e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(base))return
 const target=new URL(e.request.url)
 target.search='';target.hash=''
 e.respondWith((async()=>{
  const c=await caches.open(name)
  if(!await c.match(url('.ready')))return Response.error()
  return (await c.match(target.href===base?url('index.html'):target.href))||new Response('Unknown study resource',{status:404})
 })())
}
