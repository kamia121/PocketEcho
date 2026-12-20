import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import '../public/depth.js'
const code=n=>readFileSync('public/'+n+'.js','utf8')
const worker=vm.createContext({})
vm.runInContext('self=globalThis;'+code('worker'),worker)
const cycles=(ed,es,t=200)=>JSON.parse(JSON.stringify(worker.completeCycles(ed,es,t)))
test('end clipping and edge peaks never contribute a shortened EF beat',()=>{
 const ed=[20,61,101,143],es=[4,35,76,120,157]
 const full=cycles(ed,es)
 assert.equal(full.skipped,1)
 assert.deepEqual(full.beats,[{ed:20,es:35,nextEd:61},{ed:61,es:76,nextEd:101},{ed:101,es:120,nextEd:143}])
 assert.deepEqual(cycles([...ed,199],es).beats,full.beats)
 assert.equal(cycles([...ed,191],es).beats.length,4)
 assert.equal(cycles([0,35],[12],50).beats.length,0)
 assert.equal(cycles([10],[20],50).beats.length,0)
 assert.equal(cycles([2,40],[19,25],50).beats.length,0)
 assert.equal(cycles([2,40],[39],50).beats.length,0)
 assert.equal(cycles([2,40],[3],50).beats.length,0)
 assert.equal(cycles([2,40],[18],50).beats.length,1)
})
test('complete single beats require scale, intact geometry and an explicit limited-confidence label',()=>{
 const shape=w=>{
  const p=[55,90]
  for(let i=1;i<=40;i++)p.push(55+(i<=20?-w:w),90-3*Math.min(i,41-i))
  return p.concat(55,30)
 }
 const b={ed:2,es:15,nextEd:34,pointsED:shape(15),pointsES:shape(10),traceDepth:{ED:20,ES:20},drawable:true,flag:false,ef:55}
 const r={T:50,grade:'red',ef:55,passed:1,beats:[b]}
 const values=PocketDepth.beats(r,10)
 assert(values[0].limited&&values[0].sv>0)
 assert.match(PocketDepth.display(values),/Low confidence/)
 assert.equal(PocketDepth.beats(r,0).length,0)
 for(const change of [{nextEd:49},{nextEd:null},{flag:true},{traceDepth:{ED:18,ES:20}}])
  assert.equal(PocketDepth.beats({...r,beats:[{...b,...change}]},10).filter(Boolean).length,0)
 assert.deepEqual(PocketDepth.beats({...r,reason:'Possible glare'},10),[])
})
test('automatic noise detector leaves flat areas and sharp straight transitions unchanged',()=>{
 const ctx=vm.createContext({})
 const app=code('app')
 vm.runInContext(app.slice(app.indexOf('function smoothFrame'),app.indexOf('function landmarks')),ctx)
 const data=new Uint8Array(12544*50)
 data.fill(60);assert(!ctx.noisyWindow(data,50))
 for(let i=0;i<data.length;i++)data[i]=i%112<60?40:200
 assert(!ctx.noisyWindow(data,50))
 for(let i=0;i<data.length;i++)data[i]=(i%2===Math.floor(i/112)%2)?90:110
 assert(ctx.noisyWindow(data,50))
 const original=data.slice(0,12544),filtered=ctx.smoothFrame(original)
 assert.notDeepEqual(filtered,original)
 assert.equal(original[113],90)
})
test('RV assist only relaxes lateral centering for a complete, supported contraction',()=>{
 const ctx=vm.createContext({location:{pathname:'/'}})
 vm.runInContext(code('chambers'),ctx)
 const seq=[115,150,200,180,130,110,100,120,140,160,165,166].map(size=>({x:46,y:50,size}))
 assert.throws(()=>ctx.pickRV(seq,12))
 const pair=ctx.pickRV(seq,12,true)
 assert(pair.i<pair.j&&pair.fac>0)
 for(const invalid of [{cut:true},{split:true},{x:63},{y:95}])
  assert.throws(()=>ctx.pickRV(seq.map(v=>({...v,...invalid})),12,true))
 assert.throws(()=>ctx.pickRV(seq.map(v=>({...v,size:120})),12,true))
 assert.throws(()=>ctx.pickRV(seq.map(()=>null),12,true))
})

test('the live number is held through rapid changes and reset across gaps',()=>{
 const ctx=vm.createContext({})
 vm.runInContext(code('motion'),ctx)
 const a=ctx.areaReadout()
 assert.equal(a.update(17,0),17)
 assert.equal(a.update(48,120),17)
 assert.equal(a.update(14,300),17)
 assert.equal(a.update(28,510),48)
 assert.equal(a.update(36,620),48)
 assert.equal(a.update(6,1100),6)
 a.reset()
 assert.equal(a.update(10,1200),10)
})
