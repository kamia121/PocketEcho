import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const code=f=>readFileSync('public/'+f+'.js','utf8')
const setup=()=>{
 const ctx=vm.createContext({location:{pathname:'/'},c:{width:300,height:300},measure:()=>1})
 vm.runInContext(code('chambers'),ctx)
 return ctx
}
const points=Array.from({length:18},(_,i)=>({x:56+17*Math.cos(2*Math.PI*i/18),y:70+10*Math.sin(2*Math.PI*i/18)}))
function pixels(mode){
 const p=new Uint8Array(12544)
 for(let y=0;y<112;y++)for(let x=0;x<112;x++){
  let v=34
  if(mode==='tissue'||y<60)v=24+((x*29+y*73)%107)
  else if(y===80||x>70&&x<73)v=205
  p[112*y+x]=v
 }
 return p
}
test('atrial proposals on a dark monitor margin with a bright rule are rejected',()=>{
 const c=setup()
 assert(!c.atrialSupport(points,pixels('margin')))
 assert(!c.atrialSupport(points,new Uint8Array(12544)))
 assert(c.atrialSupport(points,pixels('tissue')))
 const crop={x:40,y:10,side:224}
 for(const flip of [true,false]){
  assert(!c.screenAtrialMask({points},pixels('margin'),crop,flip))
  assert(c.screenAtrialMask({points},pixels('tissue'),crop,flip))
  const original=points.map(p=>({...p,x:p.x+120}))
  assert.equal(c.screenAtrialMask({points,original},pixels('tissue'),crop,flip).original,null)
 }
})
test('vertical depth rejects both source and alternate crops and invalidates existing automatic areas',()=>{
 const c=setup()
 vm.runInContext('verticalScale=scaleCommitted=true;scaleMarks=[{y:12},{y:135}]',c)
 for(const flip of [true,false]){
  assert(c.screenAtrialMask({points},pixels('tissue'),{x:0,y:0,side:112},flip))
  assert(!c.screenAtrialMask({points},pixels('tissue'),{x:0,y:0,side:224},flip))
 }
 vm.runInContext("study=studies.a4c=emptyStudy();for(const name of ['la','ra'])study[name].area={auto:true,points:[{x:44,y:180}]};recheckAtrialDepth()",c)
 assert.equal(vm.runInContext('!!study.la.area||!!study.ra.area',c),false)
})
test('review uses the median of individual selected beats, rejects overlap and permits adjacent intervals',()=>{
 const c=vm.createContext({})
 vm.runInContext(code('clip-review'),c)
 const a={use:true,start:0,end:4,values:[20,24,40]},b={use:true,start:4,end:8,values:[60],warn:true}
 assert.equal(c.selectedSummary([a,b]).median,32)
 assert(c.selectedSummary([a,b]).warn)
 assert(!c.overlaps(a,b));assert(c.overlaps(a,{...b,start:3.98}))
 b.use=false
 assert.equal(c.selectedSummary([a,b]).median,24)
 assert(!c.selectedSummary([a,b]).warn)
 a.use=false
 assert.equal(c.selectedSummary([a,b]).median,null)
})
