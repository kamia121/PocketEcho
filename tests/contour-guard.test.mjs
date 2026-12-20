import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import '../public/edges.js'
import '../public/depth.js'
import {usable} from '../study/motion.mjs'

const worker=vm.createContext({})
vm.runInContext('self=globalThis;'+readFileSync('public/worker.js','utf8'),worker)
const {phaseDepth,assess}=worker
function shape(){
 const p=[56,91]
 for(let i=1;i<=40;i++){
  const j=Math.min(i,41-i)
  p.push(56+(i<=20?-1:1)*15*Math.sin(j*Math.PI/40),91-j*3)
 }
 return p.concat(56,31)
}
const beat=(ed=shape(),es=shape())=>({ed:3,es:17,pointsED:ed,pointsES:es,ef:60})
function run(...beats){return assess({beats,T:50},50)}

test('normal tilted and curved walls keep both complete arcs and raw measurements',()=>{
 for(const angle of [-.5,0,.42]){
  const p=shape()
  for(let i=0;i<p.length;i+=2){
   const x=p[i]-56,y=p[i+1]-56
   p[i]=56+x*Math.cos(angle)-y*Math.sin(angle)
   p[i+1]=56+x*Math.sin(angle)+y*Math.cos(angle)
  }
  const b=beat(p,p),r=run(b,beat())
  assert.equal(b.flag,false)
  assert.equal(r.passed,2)
  assert.equal(r.ef,60)
  assert.equal(PocketEdges.note(b),'')
  assert.deepEqual(PocketEdges.arc(b,'ED'),[...Array.from({length:21},(_,i)=>20-i),...Array.from({length:20},(_,i)=>40-i)])
 }
})
test('a remote two-point basal spike returning to the wall is trimmed before the jump in either phase',()=>{
 for(const side of [false,true])for(const phase of ['ED','ES']){
  const b=beat(),p=b['points'+phase]
  for(const j of [16,17])p[(side?41-j:j)*2]=side?5:106
  const r=run(b,beat(),beat())
  assert.equal(b.traceDepth[phase],15)
  assert.equal(b.traceDepth[phase==='ED'?'ES':'ED'],20)
  assert(b.flag&&b.drawable)
  assert.equal(r.grade,'red')
  assert.equal(r.passed,2)
  assert.notEqual(r.first,0)
  assert.equal(r.ef,60)
  assert.equal(r.screened,60)
  assert.equal(PocketDepth.beats(r,10).length,0)
  assert.equal(usable(r,false).length,0)
  const arc=PocketEdges.arc(b,phase)
  assert.equal(arc.length,31)
  assert(arc.every(i=>p[2*i]>35&&p[2*i]<76))
  const marks=PocketEdges.classify(p,new Uint8Array(12544),b.traceDepth[phase])
  for(const j of [16,17,18])for(const k of [j,41-j])assert.equal(marks[k],null)
 }
})
test('folds, switched sides, missing coordinates and a jump at the second wall apex cannot reconnect',()=>{
 const reverse=shape()
 reverse[2*16+1]=reverse[2*15+1]+4
 assert.equal(phaseDepth(reverse),15)
 const crossed=shape()
 for(let i=1;i<=40;i++)crossed[2*i]=112-crossed[2*i]
 assert.equal(phaseDepth(crossed),0)
 for(const index of [1,12,40]){
  const p=shape();p[2*index]=105
  const b=beat(p,p),r=run(b)
  assert.equal(r.passed,0)
  assert.equal(r.screened,null)
  assert.equal(r.ef,60)
  assert.deepEqual(PocketEdges.arc(b,'ES'),[])
  assert.match(PocketEdges.note(b),/omitted/)
 }
 const bad=shape();bad[28]=NaN
 assert.equal(phaseDepth(bad),0)
 assert.deepEqual(PocketEdges.arc({},'ED'),[])
})
