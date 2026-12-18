import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const source=readFileSync(new URL('../src/sw.js',import.meta.url),'utf8')
const home='https://example.test/PocketEcho/'
const cacheKey=id=>'pocketecho:'+home+':'+id
const files=id=>({'index.html':'html-'+id,'app.js':'js-'+id,'model.onnx':'same-model'})

// Keep only Cache Storage between worker instances. Reads and writes clone
// real Response streams so a consumed or shared body will fail the test.
function browser(){
 const stores=new Map(),requests=[]
 const caches={
  keys:async()=>[...stores.keys()],
  delete:async k=>stores.delete(k),
  async open(k){
   if(!stores.has(k))stores.set(k,new Map())
   const store=stores.get(k)
   return {
    match:async url=>store.get(url)?.clone(),
    put:async (url,res)=>store.set(url,res.clone())
   }
  }
 }
 function worker(id,network={},active,waiting=false){
  const entries=Object.entries(files(id)).map(([name,data])=>({
   name,url:name,size:data.length,sum:createHash('sha256').update(data).digest('hex')
  }))
  const self={registration:{scope:home},clients:{matchAll:async()=>[],claim:async()=>{}}}
  if(active)self.registration.active={postMessage(message,[port]){
   assert.equal(message,'status')
   port.postMessage({key:cacheKey(active)})
  }}
  self.registration.waiting=waiting
  const fetch=async url=>{
   const name=url.slice(home.length)
   requests.push(name)
   if(!(name in network))throw Error('Offline')
   return new Response(network[name])
  }
  vm.runInNewContext(source,{self,id,entries,URL,Response,AbortSignal,crypto,caches,fetch,MessageChannel,clearTimeout,setTimeout:(fn,ms)=>ms===1500?setTimeout(fn,ms):fn()})
  const event=name=>new Promise(resolve=>self[name]({waitUntil:resolve}))
  return {
   install:()=>event('oninstall'),
   activate:()=>event('onactivate'),
   read(url,method='GET'){
    let result
    self.onfetch({request:new Request(new URL(url,home),{method}),respondWith:r=>{result=r}})
    return result
   }
  }
 }
 async function reopen(id){
  const client=worker(id)
  const count=requests.length
  for(const [name,data] of Object.entries(files(id))){
   const response=await client.read(name==='index.html'?'./?offline':name)
   assert.ok(response.ok,name)
   assert.equal(await response.text(),data)
  }
  assert.equal(requests.length,count)
 }
 async function start(id){
  const w=worker(id,files(id))
  await w.install()
  await w.activate()
  requests.length=0
 }
 return {worker,caches,requests,stores,reopen,start}
}

test('interrupted update and wrong hash leave the old app usable, then resume verified files',async()=>{
 const {worker,caches,requests,reopen,start}=browser()
 await start('a')
 for(const app of [undefined,'js','js-x']){
  const network={'index.html':'html-b'}
  if(app)network['app.js']=app
  await assert.rejects(worker('b',network).install(),/Offline|Integrity check failed/)
  assert.equal(await (await caches.open(cacheKey('b'))).match(home+'app.js'),undefined)
  await reopen('a')
 }
 assert.equal(requests.filter(x=>x==='index.html').length,1)
 requests.length=0
 const retry=worker('b',{'app.js':'js-b'})
 await retry.install()
 assert.deepEqual(requests,['app.js'])
 await reopen('a')
 await retry.activate()
 await reopen('b')
})

test('a later release retains the last activated version, never an abandoned download',async()=>{
 const {worker,caches,start,reopen}=browser()
 await start('a')
 await caches.open('rv-fac-v1:/PocketEcho/')
 await caches.open('pocketecho:https://example.test/other/:v1')
 await assert.rejects(worker('b',{'index.html':'html-b'}).install(),/Offline/)
 await start('c')
 const names=await caches.keys()
 assert.ok(names.includes(cacheKey('a')))
 assert.ok(!names.includes(cacheKey('b')))
 assert.ok(names.includes('rv-fac-v1:/PocketEcho/'))
 assert.ok(names.includes('pocketecho:https://example.test/other/:v1'))
 await reopen('c')
 await reopen('a')
 await start('d')
 assert.ok(!(await caches.keys()).includes(cacheKey('a')))
 await reopen('c')
})

test('retry rechecks cached bytes and response status before reuse',async()=>{
 const {worker,caches,start,reopen,requests}=browser()
 await start('a')
 const partial=await caches.open(cacheKey('b'))
 await partial.put(home+'index.html',new Response('html-x'))
 await partial.put(home+'app.js',new Response('js-b',{status:503}))
 const retry=worker('b',files('b'))
 await retry.install()
 assert.deepEqual(requests,['index.html','app.js'])
 await retry.activate()
 await reopen('b')
})

test('offline handler ignores recordings, uploads and out-of-scope requests',async()=>{
 const {worker,start,stores}=browser()
 await start('a')
 const client=worker('a')
 for(const url of ['capture.mp4','blob:https://example.test/clip','../index.html','https://other.test/app.js'])
  assert.equal(client.read(url),undefined)
 assert.equal(client.read('app.js','POST'),undefined)
 assert.deepEqual([...stores.get(cacheKey('a')).keys()],Object.keys(files('a')).map(name=>home+name))
})

test('legacy upgrade defers cleanup when no activation record exists',async()=>{
 const {worker,caches,start,reopen}=browser()
 await worker('legacy',files('legacy')).install()
 await caches.open(cacheKey('partial'))
 await start('a')
 await reopen('legacy')
 await start('b')
 await reopen('a')
 assert.ok(!(await caches.keys()).includes(cacheKey('partial')))
})

test('metadata write failure cannot strand a working release or authorize stale cleanup',async()=>{
 const {caches,start,reopen}=browser()
 await start('a')
 const open=caches.open
 caches.open=async name=>{
  const cache=await open(name)
  if(name==='pocketecho-active:'+home)cache.put=async()=>{throw Error('Quota exceeded')}
  return cache
 }
 await start('b')
 await reopen('b')
 caches.open=open
 await start('c')
 await reopen('b')
 await reopen('c')
})

test('unreadable partial entry falls back to a download',async()=>{
 const {worker,stores,caches,start,reopen}=browser()
 await start('a')
 await caches.open(cacheKey('b'))
 stores.get(cacheKey('b')).set(home+'app.js',{clone(){throw Error('Read failed')}})
 const retry=worker('b',files('b'))
 await retry.install()
 await retry.activate()
 await reopen('b')
})

test('an interrupted copy can recover by downloading and verifying the same asset',async()=>{
 const {worker,caches,start,requests,reopen}=browser()
 await start('a')
 const open=caches.open
 let failed=false
 caches.open=async name=>{
  const cache=await open(name),write=cache.put
  cache.put=async (url,res)=>{
   if(name===cacheKey('b')&&url===home+'model.onnx'&&!failed){
    failed=true
    throw Error('Interrupted copy')
   }
   return write(url,res)
  }
  return cache
 }
 const retry=worker('b',files('b'))
 await retry.install()
 assert.ok(failed)
 assert.deepEqual(requests,['index.html','app.js','model.onnx'])
 await reopen('a')
 await retry.activate()
 await reopen('b')
})

test('upgrade with room for only two builds preserves the active cache and optional models',async()=>{
 const {worker,caches,start,reopen,stores}=browser()
 await start('a')
 await start('b')
 await caches.open('rv-fac-v1:/PocketEcho/')
 await caches.open('pocketecho:https://example.test/other/:v1')
 const open=caches.open
 caches.open=async name=>{
  const cache=await open(name),put=cache.put
  cache.put=async (url,res)=>{
   if(name===cacheKey('c')&&stores.has(cacheKey('a')))throw new DOMException('Full','QuotaExceededError')
   return put(url,res)
  }
  return cache
 }
 const next=worker('c',files('c'),'b')
 await next.install()
 assert.ok(!stores.has(cacheKey('a')))
 assert.ok(stores.has('rv-fac-v1:/PocketEcho/'))
 assert.ok(stores.has('pocketecho:https://example.test/other/:v1'))
 await reopen('b')
 await next.activate()
 await reopen('c')
 await reopen('b')
})

test('a stale activation record or waiting worker prevents early cleanup',async()=>{
 const {worker,caches,start,reopen,stores}=browser()
 await start('a')
 await start('b')
 await worker('c',files('c'),'a').install()
 await worker('d',files('d'),'b',true).install()
 for(const id of ['a','b','c','d'])assert.ok(stores.has(cacheKey(id)))
 await reopen('b')
})
