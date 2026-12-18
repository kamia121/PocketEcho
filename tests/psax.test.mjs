import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const motion=readFileSync(new URL('../public/motion.js',import.meta.url),'utf8')
const api=vm.createContext({Math})
vm.runInContext(motion,api)

// Synthetic grayscale only. No downloaded loops, labels, camera access or models.
function cine({mode='',r=23,x0=64,contrast=135,frames=27}={}){
 const w=128,h=112
 let state=27
 const noise=()=>((state=state*16807%2147483647)%10)
 return Array.from({length:frames},(_,i)=>{
  const phase=(i-5)*Math.PI/7
  const radius=r*(mode==='still'||mode==='pan'?1:1+.17*Math.cos(phase))
  const cx=x0+(mode==='pan'?Math.round(12*Math.cos(phase)):0)
  const pixels=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const a=(x-cx)/radius,b=(y-56)/radius,t=Math.hypot(a,b)
   let wall=t>1&&t<1.55
   if(mode==='open'&&a<-.4)wall=false
   if(mode==='mid'&&Math.hypot(Math.abs(a)-.55,b-.38)<.24)wall=true
   if(mode==='basal'&&Math.abs(b)<.13&&Math.abs(a)<.73&&Math.sin(phase)>.4)wall=true
   pixels[y*w+x]=(wall?contrast:0)+10+noise()
  }
  return {w,h,pixels,time:2+i/16}
 })
}
test('chronological same-cycle ED and ES with native, closed outline geometry',()=>{
 const pair=api.saxSuggest(cine())
 assert.ok(pair)
 assert.equal(pair.level,'')
 assert.equal(pair.ed.points.length,16)
 assert.ok(pair.es.time>pair.ed.time&&pair.es.time-pair.ed.time<.6)
 assert.ok(pair.ed.time>=2&&pair.es.time<=2+26/16)
 for(const q of [pair.ed,pair.es]){
  const radius=23*(1+.17*Math.cos(((q.time-2)*16-5)*Math.PI/7))
  const errors=q.points.map(p=>Math.abs(Math.hypot(p.x-64,p.y-56)-radius))
  assert.ok(Math.max(...errors)<3,errors.join(' '))
  assert.ok(Math.abs(q.area/Math.PI/radius**2-1)<.13)
 }
})
test('paired peripheral and mobile central echoes give different tentative levels',()=>{
 assert.equal(api.saxSuggest(cine({mode:'mid'}))?.level,'mid')
 assert.equal(api.saxSuggest(cine({mode:'basal'}))?.level,'basal')
})
test('reject short, static, translating, low contrast, tiny, clipped or open rings',()=>{
 for(const opts of [{frames:8},{mode:'still'},{mode:'pan'},{contrast:3},{r:9},{x0:20},{mode:'open'}])
  assert.equal(api.saxSuggest(cine(opts)),null,JSON.stringify(opts))
})
test('do not bridge failed frames or use a monotone contraction without recovery',()=>{
 const data=cine({frames:16})
 data[8].pixels.fill(0)
 assert.equal(api.saxSuggest(data),null)
 assert.equal(api.saxSuggest(cine({frames:13})),null)
 const gap=cine({frames:16})
 for(const q of gap.slice(8))q.time+=.5
 assert.equal(api.saxSuggest(gap),null)
})
test('flag a sweep between levels before offering a contour',()=>{
 const first=cine({mode:'mid',frames:16})
 const second=cine({mode:'basal',frames:16}).map(f=>({...f,time:f.time+1}))
 const result=api.saxSuggest([...first,...second])
 assert.ok(result?.mixed)
 assert.equal(result.ed,undefined)
})
test('review is tied to source and range, requires both frames and a level, and preserves prior edits',()=>{
 const state=vm.createContext({
  traces:{},plane:'psax',chamber:'lv',stream:null,url:'test',scaling:false,
  active:'',track:null,busy:false,runId:1,v:{videoWidth:400,videoHeight:300,currentTime:1,paused:true},
  scanRange:()=>({start:0,end:3}),$(){return level},measure:()=>100,setPhase(k){state.selected=k},
  seek(t){state.v.currentTime=t}
 })
 const level={value:''}
 vm.runInContext(motion,state)
 const run=s=>vm.runInContext(s,state)
 run(`saxUI={level:{value:''}}
  saxDraft={source:url,owner:traces,id:runId,start:0,end:3,width:400,height:300,origin:0,
   phase:'ed',seen:{ed:true},pair:{level:'mid',ed:{time:1,points:[{}]},es:{time:1.4,points:[{}]}}}`)
 const accept=()=>run('acceptSax()')
 accept()
 assert.equal(state.traces.ed,undefined)
 run("saxUI.level.value='basal'")
 accept()
 assert.equal(state.traces.ed,undefined)
 run("saxDraft.seen.es=true;saxUI.level.value=''")
 accept()
 assert.equal(state.traces.ed,undefined)
 run("saxUI.level.value='apical'")
 for(const change of [{url:'other'},{runId:2},{chamber:'rv'},{plane:'a4c'},{active:'ed'},
  {scanRange:()=>({start:.5,end:3})},{busy:true},{v:{...state.v,currentTime:1.2}}]){
  const key=Object.keys(change)[0],old=state[key]
  Object.assign(state,change)
  accept()
  assert.equal(state.traces.es,undefined)
  state[key]=old
 }
 const existing=state.traces.ed={points:[{x:5,y:6}]}
 accept()
 assert.equal(state.traces.ed,existing)
 assert.equal(state.traces.es,undefined)
 delete state.traces.ed
 accept()
 assert.equal(level.value,'apical')
 assert.equal(state.selected,'ed')
 assert.equal(state.traces.ed.time,1)
 assert.equal(state.traces.es.time,1.4)
 assert.equal(run('saxDraft'),null)
})
test('a two-sample dip or repeated stills cannot establish phase timing',()=>{
 const frames=cine({frames:18})
 const pick=order=>order.map((idx,i)=>({...frames[idx],time:i/16}))
 const dip=pick([1,2,3,4,5,9,12,15,16,17,4,5,5,5])
 const replay=pick([1,1,1,5,5,5,5,9,9,9,12,12,12,5,5,5])
 assert.equal(api.saxSuggest(dip),null)
 assert.equal(api.saxSuggest(replay),null)
})
