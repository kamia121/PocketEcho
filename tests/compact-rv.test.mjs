import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
function fixture(){
 const nodes={},storage=new Map(),calls=[]
 const noop=()=>{}
 for(const [,id] of read('index.html').matchAll(/ id=(\w+)/g))
  nodes[id]={id,getBoundingClientRect:()=>({left:0,top:0,width:360,height:340}),removeAttribute:noop,setAttribute:noop,classList:{toggle:noop},replaceChildren:noop}
 const {v,c}=nodes
 const draw=new Proxy({getImageData:()=>({data:new Uint8Array(50176).fill(20+Math.round(v.currentTime*75))})},
  {get:(t,k)=>t[k]||noop})
 const canvas=()=>({getContext:()=>draw})
 Object.assign(c,canvas(),{width:624,height:480})
 Object.assign(v,{currentTime:0,duration:2,videoWidth:624,videoHeight:480,paused:true,pause:noop,load:noop,addEventListener:noop})
 const env=vm.createContext({window:{},navigator:{standalone:true},matchMedia:()=>({matches:true}),performance,URL,Blob,
  setTimeout,clearTimeout,clearInterval,setInterval,cancelAnimationFrame:noop,Option:class{},
  document:{createElement:canvas,getElementById:id=>nodes[id]},calls,
  location:{pathname:'/test/',protocol:'https:',href:'https://example.org/test/'},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}})
 const run=code=>vm.runInContext(code,env)
 for(const f of ['motion','chambers','viewer','app'])run(read(f+'.js'))
 run(`load(new Blob([]));choose('rv');moveTo=async t=>{v.currentTime=t}
  readSector=()=>({});borderPixels=()=>null
  atrialBytes=async()=>{calls.push('atria');return new Uint8Array(1)}
  rvBytes=async()=>{calls.push('dedicated');rvReady=true;return new Uint8Array(1)}
  let fail=false
  job=async(data,onProgress,weights,mode)=>{
   const n=data.length/12544
   calls.push(mode,n)
   if(fail)throw Error('Simulated failure')
   const series=n===2?[180,90]:n===1?[180]:[110,150,180,150,110,90,100,140,180,115,90,120]
   return {masks:series.map(size=>({size,x:25,y:40,points:[[14,20],[14,35],[14,50],[28,50],[42,50],[42,35],[42,20]].map(([x,y])=>({x:x*size/180,y}))}))}
  }`)
 const select=mode=>{nodes.rvModel.value=mode;nodes.rvModel.onchange()}
 return {n:nodes,run,storage,calls,select}
}

test('v1 RV extraction requires class 4 to beat every other class, including background',()=>{
 const ctx=vm.createContext({})
 vm.runInContext('self=globalThis;'+read('worker.js'),ctx)
 const n=12544,a=new Float32Array(5*n).fill(-4)
 for(let y=30;y<60;y++)for(let x=20;x<38;x++)a[4*n+y*112+x]=-1
 const m=ctx.compactRVBoundary(a)
 assert.equal(m.size,540);assert.equal(m.points.length,18);assert.equal(m.rim.length,90)
 for(let j=0;j<4;j++){
  const tie=a.slice();tie.fill(-1,j*n,(j+1)*n)
  assert.equal(ctx.compactRVBoundary(tie),null)
 }
 assert.throws(()=>ctx.compactRVBoundary(a.subarray(n)))
})

test('compact requires no dedicated download, selection persists, failed reruns leave traces intact',async()=>{
 const {n,run,calls,select,storage}=fixture()
 assert.match(read('index.html'),/option value=compactRV selected/)
 await n.rvRun.onclick()
 assert.deepEqual(calls,['atria','compactRV',24])
 const first=run('study.rv')
 assert.equal(first.ed.rvModel,'compactRV')
 assert.match(n.result.textContent,/Compact/)
 select('rv')
 assert.equal(storage.get('pocket-rv-model-/test/'),'rv')
 assert.match(n.rvSize.textContent,/79 MB/)
 assert.equal(n.rvSame.hidden,false)
 assert.equal(run('study.rv'),first)
 run('fail=true');await n.rvRun.onclick();await n.rvSame.onclick()
 assert.equal(run('study.rv'),first)
 assert.match(n.result.textContent,/Compact/)
 run('fail=false')
 n.mirror.checked=true;n.rvBox.value='0.65'
 await n.rvSame.onclick()
 const second=run('study.rv')
 assert.equal(second.ed.rvModel,'rv');assert.equal(second.es.rvModel,'rv')
 assert.equal(second.ed.time,first.ed.time);assert.equal(second.es.time,first.es.time)
 assert.deepEqual(second.ed.rvInput,first.ed.rvInput)
 assert.deepEqual(calls.slice(-3),['dedicated','rv',2])
 assert.match(n.result.textContent,/EchoNet-RV/)
 select('compactRV')
 await n.rvRun.onclick()
 assert.equal(run('study.rv.ed.rvModel'),'compactRV')
 assert.deepEqual(calls.slice(-3),['atria','compactRV',24])
})

test('manual edits, model-only review, partial phases and undo cannot silently mix two networks',async()=>{
 const {n,run,select,calls}=fixture()
 await n.rvRun.onclick()
 const old=run('study.rv')
 select('rv')
 run('recordEdit(traces.ed)')
 assert.equal(run('rvPlan(traces).canRun'),false)
 await n.rvRun.onclick();await n.rvSame.onclick()
 assert.equal(run('study.rv'),old)
 n.undo.onclick()
 run('traces.ed.raw=true')
 assert.equal(run('rvPlan(traces).compare'),false)
 run('traces.ed.raw=false')
 n.reset.onclick();n.ed.onclick()
 assert.equal(n.rvSuggest.hidden,true)
 await n.rvSuggest.onclick()
 assert.equal(calls.length,3)
 select('compactRV')
 assert.equal(n.rvSuggest.hidden,false)
 await n.rvSuggest.onclick()
 assert.equal(run('traces.ed.rvModel'),'compactRV')
 n.undo.onclick()
 assert.equal(run('traces.ed.rvModel'),undefined)
 assert.equal(run('traces.ed.points.length'),0)
 run("traces.ed.rvModel='rv'")
 assert.equal(run("valueFor('rv')"),'')
 n.rvClear.onclick()
 run("localStorage.setItem=()=>{throw Error('blocked')}")
 select('rv')
 assert.equal(run('rvPlan(traces).model'),'rv')
})
