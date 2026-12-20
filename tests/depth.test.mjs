import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pairReady} from '../study/review.mjs'
import '../public/depth.js'
import '../public/edges.js'

const {vertical,beats,monitorBox}=globalThis.PocketDepth
function contour(width,length){
 const p=[56,90]
 for(let i=1;i<=40;i++)p.push(56+(i<=20?-1:1)*width/2,90-length*Math.min(i,41-i)/20)
 return p.concat(56,90-length)
}
const b={pointsED:contour(40,80),pointsES:contour(30,60),ed:4,es:17,ef:58,drawable:true}
const r={beats:[b,{...b,ed:40,es:52}],T:100,passed:2,ef:58,grade:'green'}
test('manual vertical spans, invalid marks and centered wide framing',()=>{
 assert.equal(vertical(20,400,19,480),20)
 assert.equal(vertical(10,310,15,480),20)
 for(const v of [[4,3,19,480],[0,10,15,480],[0,400,0,480],[0,400,NaN,480],[0,481,19,480]])assert.equal(vertical(...v),0)
 assert.deepEqual(monitorBox(1920,1080),{x:240,y:0,w:1440,h:1080})
})
test('disk sum gives mL per beat and scales with the cube of pixel distance',()=>{
 const rows=beats(r,10)
 assert.equal(rows.length,2)
 assert.equal(rows[1].number,2)
 assert(Math.abs(rows[0].ed-Math.PI*4*8)<1e-9)
 assert(Math.abs(rows[0].es-Math.PI*2.25*6)<1e-9)
 assert(Math.abs(rows[0].sv-Math.PI*(32-13.5))<1e-9)
 assert.equal(beats(r,20)[0].sv,rows[0].sv/8)
 for(const change of [{grade:'red'},{passed:1},{ef:NaN}])assert.deepEqual(beats({...r,...change},10),[])
 assert.deepEqual(beats(r,0),[])
 assert.equal(beats({...r,beats:[{...b,fallback:true},b]},10)[0],null)
 assert.equal(beats({...r,beats:[{...b,es:1},b]},10)[0],null)
})
test('edge check accepts a coherent step, rejects glare, flat, reversed and isolated features',()=>{
 const p=new Uint8Array(12544)
 const check=()=>PocketEdges.supported(p,56,56,12,0)
 p.fill(50);assert(!check())
 p[56*112+57]=200;assert(!check())
 for(let j=0;j<112;j++)p.fill(160,j*112+56,(j+1)*112)
 assert(check())
 assert(!PocketEdges.supported(p,56,56,-12,0))
 assert(!PocketEdges.supported(p,0,56,12,0))
 for(let j=0;j<112;j++)p.fill(255,j*112+56,(j+1)*112)
 assert(!check())
})
test('only matching complete saved results in the active session can reveal a pair',()=>{
 const records=['file','cam'].map((arm,id)=>({meta:{arm,id,build:'current',code:'pair',state:'complete'}}))
 const session=new Map([['file',{id:0}],['cam',{id:1}]])
 const ready=()=>pairReady(records,'current','pair',session)
 assert(ready())
 assert(!pairReady(records.slice(0,1),'current','pair',session))
 for(const [key,value] of Object.entries({code:'different',build:'other',state:'started',id:99})){
  const m=records[1].meta,prev=m[key]
  m[key]=value;assert(!ready());m[key]=prev
 }
 session.clear();assert(!ready())
})
test('teaching and paired review ship the same worker, calibration and edge code as RC',()=>{
 for(const file of ['edges.js','depth.js','worker.js']){
  assert.deepEqual(readFileSync('dist/rc/'+file),readFileSync('dist/study/'+file))
 }
})

test('manual depth controls both atrial areas in native coordinates and resets on crop',async()=>{
 const {default:vm}=await import('node:vm')
 const el={spanCm:{value:'15'},aspect:{value:'1.33'}}
 const ctx=vm.createContext({$:id=>el[id],PocketDepth,location:{pathname:'/'},region:null,quad:null,
   v:{videoWidth:600,videoHeight:400},measure:points=>points[0].size})
 vm.runInContext(readFileSync('public/chambers.js','utf8'),ctx)
 const run=src=>vm.runInContext(src,ctx)
 run("study=studies.a4c=emptyStudy();checkScaleGeometry();study.la.area={points:[{size:10000,y:100}]};study.ra.area={points:[{size:6400,y:100}]}")
 run('verticalScale=true;scaling=true;scaleMarks=[{x:20,y:10},{x:90,y:310}];pxPerCm=scaleValue()')
 assert.equal(run("valueFor('la')"),(10000).toLocaleString()+' px²')
 run('scaling=false;scaleCommitted=true')
 assert.equal(run("valueFor('la')"),'25.0 cm²')
 assert.equal(run("valueFor('ra')"),'16.0 cm²')
 run("scaleMarks[1].y=390;$('spanCm').value='19';pxPerCm=scaleValue()")
 assert.equal(run("valueFor('ra')"),'16.0 cm²')
 run("region={x:50,y:0,w:500,h:400};checkScaleGeometry()")
 assert.equal(run("valueFor('ra')"),(6400).toLocaleString()+' px²')
 assert.equal(run("valueFor('la')"),(10000).toLocaleString()+' px²')
})

test('flagged EF is reviewable without promoting it to a usable stroke volume',async()=>{
 const {snapshot}=await import('../study/review.mjs')
 const sampled={T:100,glare:false,data:new Uint8Array(100*12544)}
 for(const change of [{grade:'red'},{passed:0},{beats:[{...b,drawable:false}]}]){
  const item=snapshot({...r,...change},sampled)
  assert.equal(item.text,'EF 58.0%')
  assert.equal(item.ok,false)
 }
 assert.equal(snapshot(r,sampled,false).ok,false)
 assert.equal(snapshot(r,{...sampled,glare:true}).ok,false)
 for(const invalid of [{reason:'Possible blank or frozen input'},{ef:NaN},{ef:Infinity},{ef:-5},{ef:101}]){
  assert.equal(snapshot({...r,...invalid},sampled),null)
 }
})
