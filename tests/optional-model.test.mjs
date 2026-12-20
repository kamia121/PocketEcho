import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {webcrypto,createHash} from 'node:crypto'

const source=readFileSync('public/chambers.js','utf8')
const data=Array.from({length:8},(_,i)=>Buffer.from([i,10,20,30]))
const entries=data.map((item,i)=>({name:'rv-'+i+'.bin',size:item.length,sum:createHash('sha256').update(item).digest('hex')}))
function fixture(){
 const cache=new Map(),calls=[],updates=[]
 let failing=true
 const api=vm.createContext({
   localCache:{match:async()=>({json:async()=>entries})},location:new URL('https://example.org/PocketEcho/'),URL,Response,
   crypto:webcrypto,AbortController,setTimeout:(f,t)=>t<30000?setTimeout(f,0):setTimeout(f,t),clearTimeout,
   caches:{open:async()=>({match:async k=>cache.get(k)?.clone(),delete:async k=>cache.delete(k),put:async(k,r)=>cache.set(k,r)})},
   $:()=>({}),rvReady:false,render(){},
   fetch:async url=>{
     const i=Number(url.match(/rv-(\d)/)[1])
     calls.push(i)
     if(i===3&&failing)throw Error('Load failed')
     if(i===4&&calls.filter(n=>n===4).length===1)return new Response(Buffer.alloc(4))
     return new Response(data[i])
   }
 })
 vm.runInContext(source.slice(source.indexOf('const rvCacheName'),source.indexOf('function pickRV')),api)
 return {cache,calls,updates,resume(){failing=false},run:()=>api.rvBytes(()=>{},(f,label)=>updates.push(label))}
}
test('verified parts survive dropped transfers, and corrupt bytes are retried',async()=>{
 const f=fixture()
 await assert.rejects(f.run(),/Part 4\/8 interrupted/)
 assert.equal(f.cache.size,3)
 f.resume()
 assert.deepEqual(Buffer.from(await f.run()),Buffer.concat(data))
 assert.equal(f.calls.filter(n=>n===0).length,1)
 assert.equal(f.calls.filter(n=>n===4).length,2)
 assert.equal(f.cache.size,8)
 assert(f.updates.some(s=>s.includes('Retry')))
 const n=f.calls.length
 await f.run()
 assert.equal(f.calls.length,n)
})
