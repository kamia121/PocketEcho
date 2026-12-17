import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const code=name=>fs.readFileSync('dist/'+name,'utf8')
const html=code('index.html'),app=code('app.js')
const chamberCode=code('chambers.js');new vm.Script(chamberCode)
const ids=[...html.matchAll(/ id=(\w+)/g)].map(m=>m[1])
assert.equal(ids.length,new Set(ids).size)
for(const [,id] of (app+chamberCode).matchAll(/\$\('([\w]+)'\)/g))assert.ok(ids.includes(id),id)
for(const name of ['app.js','sw.js','worker.js'])new vm.Script(code(name))
const ctx=vm.createContext({})
vm.runInContext('self=globalThis;'+code('worker.js'),ctx)
const p=Array.from({length:84},(_,i)=>i%2?10+Math.floor(i/2):55)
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
