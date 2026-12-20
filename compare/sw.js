// The build includes only these comparison assets, never either viewer's cache.
const base=self.registration.scope
const prefix='pe-compare:'+base+':'
const key=prefix+revision
const url=file=>new URL(file,base).href
self.oninstall=e=>e.waitUntil((async()=>{
  const cache=await caches.open(key)
  for(const [file,digest] of Object.entries(assets)){
    const response=await fetch(url(file),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
    const bytes=await response.clone().arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
    if(!response.ok||hash!==digest)throw Error('Unexpected comparison asset')
    await cache.put(url(file),response)
  }
})())
self.onactivate=e=>e.waitUntil((async()=>{
  await self.clients.claim()
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==key)await caches.delete(k)
})())
self.onfetch=e=>{
  const target=new URL(e.request.url)
  if(e.request.method!=='GET'||!target.href.startsWith(base))return
  target.search=target.hash=''
  const href=target.href===base?url('index.html'):target.href
  if(Object.keys(assets).some(file=>url(file)===href))
    e.respondWith(caches.open(key).then(async c=>await c.match(href)||Response.error()))
}
