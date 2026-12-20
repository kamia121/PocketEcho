import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const read=name=>readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8')
function fixture(){
 const v={videoWidth:480,videoHeight:480,currentTime:1,paused:true}
 const ui=vm.createContext({location:{pathname:'/'},v,c:{width:480,height:480}})
 vm.runInContext(read('app').split('function square')[0]+read('chambers'),ui)
 ui.borderPixels=()=>null
 const worker=vm.createContext({})
 vm.runInContext('self=globalThis;'+read('worker'),worker)
 const mask=Uint8Array.from({length:112*112},(_,i)=>Math.hypot(i%112-56,Math.floor(i/112)-56)<21?1:0)
 const m=worker.rvBoundary(mask)
 const map=p=>({x:4*p.x,y:4*p.y})
 const points=m.points.map(map),rim=m.rim.map(map)
 const s={points,rim,unit:4,time:1}
 return {ui,v,m,s,worker}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)

test('the dense outline preserves mask detail and interpolates tracking without moving hinges',()=>{
 const {ui,m,s}=fixture()
 assert.equal(m.points.length,18)
 assert.equal(m.rim.length,90)
 const d=ui.denseBorder(s.points,s.rim,0,false)
 assert.equal(d.length,72)
 const area=m.size*16
 assert.ok(Math.abs(ui.measure(d,false)-area)<Math.abs(ui.measure(s.points,false)-area))
 const anchors=[...s.points.slice(14),...s.points.slice(0,11)]
 const moved=anchors.map(p=>({x:p.x+6,y:p.y-3}))
 const a=ui.denseBorder(anchors,s.rim,15,true),b=ui.denseBorder(moved,s.rim,15,true)
 for(let i=0;i<a.length;i++){close(b[i].x,a[i].x+6);close(b[i].y,a[i].y-3)}
 for(const [p,q] of [[b[0],moved[0]],[b.at(-1),moved.at(-1)]]){
  close(p.x,q.x);close(p.y,q.y)
 }
 assert.ok(ui.measure(b,false)>0)
 assert.equal(ui.denseBorder(anchors,s.rim,null,true),null)
})

test('native edges require local evidence, respect reflections and leave fitted endpoints fixed',()=>{
 const {ui}=fixture()
 const p=Array.from({length:72},(_,i)=>({x:220+80*Math.cos(i*Math.PI/36),y:220+80*Math.sin(i*Math.PI/36)}))
 const pixels=(x,y)=>Math.hypot(x-220,y-220)>=83?170:8
 for(const points of [p,[...p].reverse()]){
  const r=ui.nativeEdges(points,false,5,pixels)
  assert.ok(r.supported>=60)
  assert.ok(ui.measure(r.moved,false)>ui.measure(points,false))
  r.moved.forEach((q,i)=>assert.ok(Math.hypot(q.x-points[i].x,q.y-points[i].y)<=4.51))
  const weak=ui.nativeEdges(points,false,5,()=>35)
  assert.equal(weak.supported,0)
  assert.equal(ui.measure(weak.moved,false),ui.measure(points,false))
  const arc=ui.nativeEdges(points.slice(0,56),true,5,pixels)
  assert.equal(arc.moved[0],points[0]);assert.equal(arc.moved.at(-1),points[55])
 }
})

test('stale frames, unreadable images and out-of-frame perimeters fail safely',()=>{
 const {ui,v,s}=fixture()
 let reads=0
 ui.borderPixels=()=>{reads++;throw new DOMException('no pixels','InvalidStateError')}
 v.seeking=true
 assert.equal(ui.atrialDraft(s).refinement,'dense')
 v.seeking=false;v.currentTime=1.04
 assert.equal(ui.atrialDraft(s).refinement,'dense')
 assert.equal(reads,0)
 v.currentTime=1
 assert.equal(ui.atrialDraft(s).refinement,'dense')
 assert.equal(reads,1)
 const bad=s.rim.map((q,i)=>i===12?{x:-200,y:q.y}:q)
 const raw=ui.atrialDraft({...s,rim:bad})
 assert.equal(raw.points.length,18);assert.equal(raw.handles,undefined)
 assert.equal(ui.measure(raw.points,false),ui.measure(s.points,false))
})

test('drag, undo and raw comparison preserve dense geometry and the immutable scan',()=>{
 const {ui,s}=fixture()
 const original=JSON.stringify(s),t=ui.atrialDraft(s),first=JSON.stringify(t.points)
 assert.equal(t.handles.length,10)
 const index=t.handles[3],p=t.points[index]
 ui.recordEdit(t)
 t.points=ui.bendBorder(t.points,t.handles,index,{x:p.x+4,y:p.y-3},false)
 assert.ok(t.points);close(t.points[index].x,p.x+4)
 assert.notEqual(t.points[index+1].x,t.undo[0].points[index+1].x)
 for(const i of t.handles.filter(i=>i!==index))close(t.points[i].x,t.undo[0].points[i].x)
 assert.equal(ui.bendBorder(t.points,t.handles,index,{x:-2,y:0},false),null)
 assert.equal(ui.bendBorder(t.points,t.handles,index,t.points[t.handles[5]],false),null)
 Object.assign(t,t.undo.pop());assert.equal(JSON.stringify(t.points),first)
 ui.swapDraft(t);assert.equal(t.points.length,18);assert.equal(t.handles,undefined)
 ui.swapDraft(t);assert.equal(JSON.stringify(t.points),first);assert.equal(t.handles.length,10)
 assert.equal(JSON.stringify(s),original)
 const arc=ui.atrialDraft({...s,hinges:true,points:s.points.slice(0,14),arcStart:1})
 assert.equal(arc.handles.at(-1),71)
 const [a,b]=[arc.points[0],arc.points.at(-1)]
 const changed=ui.bendBorder(arc.points,arc.handles,0,{x:a.x+3,y:a.y},true)
 close(changed[0].x,a.x+3);close(changed.at(-1).x,b.x);close(changed.at(-1).y,b.y)
})

test('independent maxima survive a plausible shared frame and one missing chamber',()=>{
 const {ui}=fixture()
 const samples=Array.from({length:16},()=>({hinges:true,edge:.7,matches:12}))
 const la={peaks:[5],samples},ra={peaks:[7],samples}
 assert.equal(ui.atrialPhase(la,[],'la'),5)
 assert.equal(ui.atrialPhase(ra,[],'ra'),7)
 assert.equal(ui.pairedAtrialFrame(la,ra),-1)
 assert.equal(ui.atrialPhase({samples:[],peaks:[]},[],'ra'),-1)
 samples[7].hinges=false
 assert.equal(ui.atrialPhase({samples,peaks:[7,12]},[],'ra'),12)
})

test('native refinement is applied only to saved frames and does not alter the model draft',()=>{
 const {ui,s}=fixture()
 ui.borderPixels=()=>(x,y)=>Math.hypot(x-226,y-226)>87?140:4
 const t=ui.atrialDraft(s)
 assert.equal(t.refinement,'native')
 assert.equal(t.points.length,72)
 assert.equal(t.handles.length,10)
 assert.equal(ui.measure(t.alternate.points,false),ui.measure(s.points,false))
 ui.borderPixels=()=>()=>0
 assert.equal(ui.atrialDraft(s).refinement,'dense')
})
