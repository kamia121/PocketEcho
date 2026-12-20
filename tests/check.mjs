import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const code=name=>fs.readFileSync('dist/'+name,'utf8')
const html=code('index.html'),app=code('app.js')
const chamberCode=code('viewer.js')+code('chambers.js')+code('motion.js');new vm.Script(chamberCode)
const ids=[...html.matchAll(/ id=(\w+)/g)].map(m=>m[1])
assert.equal(ids.length,new Set(ids).size)
for(const [,id] of (app+chamberCode).matchAll(/\$\('([\w]+)'\)/g))assert.ok(ids.includes(id),id)
for(const name of ['app.js','sw.js','worker.js'])new vm.Script(code(name))
const ctx=vm.createContext({})
vm.runInContext('self=globalThis;'+code('worker.js'),ctx)
// Use an actual two-sided arc for the accepted geometry control.
const p=[55,91]
for(let i=1;i<=40;i++){
 const k=Math.min(i,41-i)
 p.push(55+(i<=20?-1:1)*Math.min(k*3,15),91-k*3)
}
p.push(55,31)
for(const [values,color] of [[[61],'red'],[[61,62],'yellow'],[[60,65,64],'green'],[[60,70,64],'yellow'],[[60,71,64],'red'],[[-2,50,55],'red']]){
 const r=ctx.assess({beats:values.map(ef=>({ef,ed:1,es:21,pointsED:p,pointsES:p}))},150)
 assert.equal(r.grade,color)
}
assert.throws(()=>ctx.assess({beats:[]},150))
console.log('UI bindings and quality thresholds passed')
// A plausible translated outline can pass the geometry test while tracking the wrong location.
const displaced=p.map((x,i)=>i%2?x:x+18)
const pair=(ef,es=p)=>({ef,ed:1,es:21,pointsED:p,pointsES:es})
const reviewed=ctx.assess({points:Array(50).fill(p).flat(),beats:[pair(83,displaced),pair(58),pair(60)]},50)
assert.equal(reviewed.ef,60)
assert.equal(reviewed.screened,59)
assert.equal(reviewed.grade,'red')
assert.equal(reviewed.passed,2)
assert.ok(reviewed.first!==0)
assert.match(reviewed.beats[0].issues.join(' '),/ES contour/)
const failed=ctx.assess({points:Array(50).fill(p).flat(),beats:[pair(60,displaced),pair(61,displaced)]},50)
assert.equal(failed.screened,null)
assert.equal(failed.passed,0)
assert.equal(failed.grade,'red')
console.log('Contour displacement, raw median and review selection passed')

// A textured image translated right by one pixel each frame. Introduce
// a one-pixel error in the center prediction and check motion correction.
{
 const images=new Uint8Array(3*12544)
 for(let y=0;y<112;y++)for(let x=0;x<112;x++)for(let t=0;t<3;t++)
  images[t*12544+y*112+x]=Math.floor((Math.sin(13*(x-t)+y*73.11)*1e5)%127)+128
 const arc=[56,91]
 for(let i=1;i<=40;i++){
  const theta=Math.min(i,41-i)*Math.PI/40
  arc.push(56+(i<=20?-15:15)*Math.sin(theta),36+55*Math.cos(theta))
 }
 arc.push(56,36)
 const move=dx=>arc.map((x,i)=>i%2?x:x+dx)
 const r={T:3,points:[...arc,...move(2),...move(2)],beats:[]}
 assert.deepEqual([...ctx.wallFlow(images,images.subarray(12544),55,21)],[1,0])
 const w=ctx.wallTrack(images,r)
 assert.deepEqual([...w.valid],[20,20,20])
 assert.equal(w.points[84],57.5)
 assert.equal(r.points[84],58)
 assert.equal(ctx.wallGeometry(arc.map((x,i)=>i===40?60:x)),19)
 assert.equal(ctx.wallGeometry(arc.map((x,i)=>i===16?85:x)),0)
 assert.equal(ctx.wallGeometry(arc.map((x,i)=>i===12?NaN:x)),0)
 const jump=ctx.wallTrack(images,{...r,points:[...arc,...move(30),...arc]})
 assert.deepEqual([...jump.valid],[0,0,0])
 assert.deepEqual([...ctx.wallTrack(new Uint8Array(images.length),r).valid],[0,0,0])
 const duplicate=Uint8Array.from([...images.slice(0,12544),...images])
 const repeat={T:4,points:[...arc,...r.points],beats:[]}
 const stable=ctx.wallTrack(duplicate,repeat)
 assert.deepEqual(stable.points.slice(0,84),stable.points.slice(84,168))
 repeat.beats=[{ed:1,es:3,flag:true}]
 assert.deepEqual([...ctx.wallTrack(duplicate,repeat).valid],[0,0,20,0])
 console.log('Wall motion correction, geometry, frozen input and repeated phase checks passed')
}

// Known motion fields. The outputs are relative displacements, never strain.
{
 const api=vm.createContext({})
 vm.runInContext(code('motion.js'),api)
 const ring=(x,y,r)=>Array.from({length:48},(_,i)=>({x:x+r*Math.cos(i*Math.PI/24),y:y+r*Math.sin(i*Math.PI/24)}))
 const ed=ring(100,100,50),es=ring(110,95,40)
 for(const level of ['basal','mid','apical']){
  const plan=api.saxPlan(ed,es,level,[{x:100,y:50},{x:50,y:100}])
  const n=level==='apical'?4:6
  assert.equal(plan.names.length,n)
  assert.equal(plan.ids[0],{basal:2,mid:8,apical:13}[level])
  const samples=Array.from({length:16},(_,j)=>{
   const f=j/15
   return api.saxEdge(plan,f,(x,y)=>Math.hypot(x-100-10*f,y-100+5*f)>50-10*f?160:0)
  })
  const r=api.saxMotion(plan,samples)
  assert.equal(r.supported,n)
  for(const curve of r.motion.series){
   assert.ok(Math.abs(curve[0])<1e-6)
   assert.ok(Math.abs(curve.at(-1)-10)<.1)
   assert.ok(Math.abs(curve[9]-6)<.1)
  }
  const blank=api.saxMotion(plan,samples.map((_,j)=>api.saxEdge(plan,j/15,()=>0)))
  assert.equal(blank.supported,0)
  assert.equal(blank.frames[7],null)
  assert.ok(blank.frames[0].pieces.every(Boolean))
  assert.ok(blank.motion.series.every(s=>s.every(v=>v===null)))
 }
 const normal=api.saxPlan(ed,es,'mid',[{x:100,y:50},{x:50,y:100}])
 const mirror=api.saxPlan(ed,es,'mid',[{x:100,y:50},{x:150,y:100}])
 const rotated=api.saxPlan(ed,es,'mid',[{x:150,y:100},{x:100,y:50}])
 normal.dirs.forEach(([x,y],i)=>{
  assert.ok(Math.abs(mirror.dirs[i][0]+x)<1e-6&&Math.abs(mirror.dirs[i][1]-y)<1e-6)
  assert.ok(Math.abs(rotated.dirs[i][0]+y)<1e-6&&Math.abs(rotated.dirs[i][1]-x)<1e-6)
 })
 assert.throws(()=>api.saxPlan(ed,es,'mid',[{x:120,y:55},{x:120,y:55}]))
 // The last two chord levels and any points turning into the valve
 // must be excluded from the visible path and the displacement samples.
 const wall=[56,91]
 for(let j=1;j<=40;j++)wall.push(j<=20?40:72,91-3*Math.min(j,41-j))
 wall.push(56,31)
 const orig=wall.slice()
 assert.deepEqual([...api.apicalLimits(wall,20)],[18,18])
 assert.deepEqual(wall,orig)
 assert.equal(api.apicalLimits(Array(84).fill(56),20),null)
 const corner=new Uint8Array(12544)
 assert.ok(api.mitralHinges(wall,corner).every(h=>h===null))
 for(let y=77;y<=81;y++)for(let x=32;x<=39;x++)corner[y*112+x]=175
 const candidates=api.mitralHinges(wall,corner)
 assert.ok(candidates[0]&&!candidates[1])
 assert.ok(api.mitralHinges(wall,new Uint8Array(12544),candidates).every(h=>h===null))
 const folded=wall.slice()
 folded[34]=49;folded[35]=43
 const ends=api.apicalLimits(folded,20)
 assert.deepEqual([...ends],[16,18])
 const pieces=api.apicalPieces(Array.from({length:35},(_,i)=>i),ends)
 assert.deepEqual([...pieces[4]],[0,1,2,3])
 assert.deepEqual([...pieces[5]],[29,30,31,32,33,34])
 assert.deepEqual(Array.from(api.apicalProfile(folded,ends).widths[4],a=>a[0]),[14,15,16])
 const ridge=new Uint8Array(112*112)
 ridge.fill(210,71*112+40,71*112+71)
 assert.deepEqual([...api.apicalLimits(wall,20,ridge)],[15,15])
 assert.deepEqual([...api.apicalLimits(wall,20,new Uint8Array(112*112))],[18,18])
 for(let id=1;id<=16;id++){
  const n=id<=12?6:4,r=id<=6?128:id<=12?88:48
  const a=2*Math.PI*(id-(id<=6?1:id<=12?7:13))/n
  assert.equal(api.segmentAt(-r*Math.sin(a),-r*Math.cos(a)),id)
 }
 assert.equal(api.segmentAt(0,0),17)
 assert.equal(api.segmentAt(160,0),0)
 assert.equal(api.segmentName(6),'Basal anterolateral')
 const profile=(d,dx=0,dy=0,depth=20)=>{
  const a=[55+dx,90+dy]
  for(let j=1;j<=40;j++){
   const k=Math.min(j,41-j)
   a.push(55+dx+(j<=20?-16+(k>=8&&k<=13?d:0):16),90+dy-3*k)
  }
  return {profile:api.apicalProfile([...a,55+dx,30+dy],[depth,depth])}
 }
 const scan={frames:Array.from({length:10},(_,i)=>profile(i/3,i/2,-i/2)),T:10}
 const b={ed:0,es:9}
 const data=api.apicalMotion(scan,b)
 assert.deepEqual(Array.from(data.ids),[14,16,9,12,3,6])
 assert.deepEqual(Array.from(data.series,s=>s.at(-1)),[0,0,5,0,0,0])
 assert.equal(api.apicalMotion(scan,{...b,flag:true}),null)
 scan.frames[9]=profile(-3,0,0,16)
 const short=api.apicalMotion(scan,b)
 assert.equal(short.partial[5],true)
 assert.equal(short.series[5].at(-1),0)
 scan.frames[9]=profile(-3,0,0,15)
 const weak=api.apicalMotion(scan,b)
 assert.deepEqual(Array.from(weak.series,s=>s.at(-1)),[0,0,-5,0,null,null])
 console.log('Named LV segments, signed motion, rotation, translation and weak borders passed')
}

// A bright AV interface with a known slope in model coordinates.
{
 const oval=(x,y,rx,ry)=>({x,y,edge:.9,points:Array.from({length:24},(_,i)=>{
  const t=i*Math.PI/12
  return {x:x+rx*Math.cos(t),y:y+ry*Math.sin(t)}
 })})
 const a=oval(52,72,14,13),v=oval(52,40,12,19)
 const frame=new Uint8Array(12544)
 assert.equal(ctx.valveHinges(a,v,frame,-1),null)
 for(let x=43;x<=61;x++)frame[112*Math.floor(59-(x-52)*.2)+x]=175
 const fit=ctx.valveHinges(a,v,frame,-1)
 assert.ok(fit&&fit.length>8)
 assert.ok(fit[0].x>fit.at(-1).x&&fit[0].y<fit.at(-1).y)
 assert.ok(Math.abs((fit[0].y+fit.at(-1).y)/2-59)<1.5)
 assert.equal(ctx.valveHinges({...a,cut:true},v,frame,-1),null)
 assert.equal(ctx.valveHinges(a,{...v,points:oval(85,40,8,19).points},frame,-1),null)
 // A real match may adjust points, but never across two framing candidates.
 const data=new Uint8Array(12544*4)
 for(let i=0;i<data.length;i++){
  const x=i%112-(Math.floor(i/12544)%2),y=Math.floor(i/112)%112
  data[i]=Math.floor((Math.sin(13*x+y*73.11)*1e5)%127)+128
 }
 const mask=dx=>({la:{...oval(52+dx,72,14,13),size:550}})
 const masks=[mask(0),mask(2),mask(0),mask(2)]
 const tracks=ctx.followAtria(masks,data,2)
 assert.ok(tracks[0].la.matches>=10)
 assert.ok(tracks[0].la.points[0].x>masks[0].la.points[0].x)
 assert.equal(masks[0].la.points[0].x,66)
 assert.ok(ctx.followAtria(masks,data,1).every(m=>m.la.matches===0&&!m.la.repeat))
 assert.ok(ctx.followAtria(masks,new Uint8Array(data.length),4).every(m=>!m.la.matches))
 const gap=ctx.followAtria([masks[0],{},masks[2]],data,3)
 assert.equal(gap[1].la,null)
 assert.equal(gap[0].la.matches+gap[2].la.matches,0)
 console.log('AV ridge geometry, weak borders, reversible matches and crop isolation passed')
}

// Portrait camera recordings have side margins in the full-frame view.
// Horizontal and vertical magnifications must always agree.
{
 const ui=vm.createContext({})
 vm.runInContext(code('viewer.js'),ui)
 const roi=ui.extent([[190,310],[355,601],null,{x:260,y:631}])
 const raw=ui.imageLayout(360,288,648,1152,null,null,false)
 assert.equal(raw.width,162);assert.equal(raw.left,99);assert.equal(raw.top,0)
 for(const [W,H] of [[360,310],[308,588],[610,316],[280,510]]){
  const b=ui.imageLayout(W,H,648,1152,roi,null,true)
  assert.ok(b.zoom>1&&b.zoom<=8)
  assert.equal(b.width/648,b.height/1152)
  assert.ok(b.left+190*b.scale>=0&&b.left+355*b.scale<=W)
  assert.ok(b.top+310*b.scale>=0&&b.top+631*b.scale<=H)
 }
 ui.liveRegion([[190,310],[355,631]])
 const box=vm.runInContext('viewer.live',ui)
 ui.liveRegion([[215,330],[342,599]])
 assert.equal(vm.runInContext('viewer.live',ui),box)
 ui.liveRegion(null);assert.equal(vm.runInContext('viewer.live',ui),null)
 console.log('Portrait letterboxing, chamber bounds and stable live focus passed')
}
