import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const ctx=vm.createContext({console})
vm.runInContext(fs.readFileSync(new URL('../public/motion.js',import.meta.url),'utf8').split('// Study map stores')[0],ctx)
// A dark cavity with bright walls on textured tissue. Walls sit at w from a
// vertical axis, apex up, in the 112 pixel model input.
const half=k=>Math.min(16,4+2.2*k)
function points(left,right,dx=0,dy=0){
 const p=[56+dx,84-dy]
 for(let i=1;i<=40;i++){
  const k=Math.min(i,41-i),y=84-2.7*k
  p.push(56+dx+(i<=20?-(half(k)-left):half(k)-right),y-dy)
 }
 return p.concat([56+dx,30-dy])
}
function picture(left,right,dx=0,dy=0,haze=false){
 const a=new Uint8Array(12544)
 for(let y=0;y<112;y++)for(let x=0;x<112;x++){
  const X=x-dx,Y=y-dy,k=(Y-28)/2.7,w=half(Math.max(0,k)),inside=k>0&&k<20&&X>55-w+left&&X<55+w-right
  const tissue=130+35*Math.sin(X*.7)+30*Math.cos(Y*.5+X*.2)
  const sector=Math.abs(X-55)<8+Y*.55
  let v=!sector?8:inside?30:tissue
  if(haze&&sector&&X>55&&k>0&&k<20)v=30+Math.max(0,Math.min(1,(X-57)/24))*90
  a[y*112+x]=v
 }
 return a
}
function run(septum,lateral,{shake=0,haze=false}={}){
 const live=ctx.liveWalls();let out=null
 for(let i=0;i<36;i++){
  const c=Math.sin(Math.PI*(i%9)/9)**2,dx=shake*Math.sin(i/5),dy=shake*Math.cos(i/7)
  out=live.add(points(septum*c,lateral*c,dx,dy),[18,18],picture(septum*c,lateral*c,dx,dy,haze),i*100)
 }
 return Array.from(out)
}
test('one fixed scale separates a vigorous, a globally weak and a regional pattern',()=>{
 const strong=run(5,5),weak=run(.6,.6),regional=run(.5,5)
 assert.ok(strong.every(x=>x>6),strong.join())
 assert.ok(weak.every(x=>x!==null&&Math.abs(x)<2.5),weak.join())
 assert.ok(regional[2]<2.5&&regional[3]>6,regional.join())
 assert.notEqual(ctx.wallColor(weak[2]),ctx.wallColor(strong[2]))
})
test('outward movement has its own color only when both mid walls are clear',()=>{
 const out=run(-3,5)
 assert.ok(out[2]<-2&&out[3]>5,out.join())
 assert.equal(ctx.wallColor(out[2]),vm.runInContext('wallColors.out',ctx))
 assert.ok(run(-3,5,{haze:true})[2]>=0)
})
test('hand movement of the picture is not read as wall movement',()=>{
 const moved=run(.5,.5,{shake:5})
 assert.ok(moved.every(x=>x!==null&&Math.abs(x)<3),moved.join())
})
test('a wall lost in haze is left out, never called weak',()=>{
 const values=run(3,5,{haze:true})
 assert.equal(values[3],null);assert.ok(values[2]>3)
 assert.equal(ctx.wallColor(null),vm.runInContext('wallColors.gray',ctx))
})
test('a short history, a gap or a scene change gives no colors',()=>{
 const live=ctx.liveWalls()
 let out;for(let i=0;i<8;i++)out=live.add(points(0,0),[18,18],picture(0,0),i*100)
 assert.ok(out.every(x=>x===null))
 assert.ok(live.add(points(0,0),[18,18],picture(0,0),5000).every(x=>x===null))
 assert.equal(live.add(points(0,0),[18,18],new Uint8Array(12544),5100),null)
})
test('located framing ignores saturated tissue outside the cavity but not glare inside',()=>{
 const w=vm.createContext({});vm.runInContext('self=globalThis;'+fs.readFileSync(new URL('../public/worker.js',import.meta.url),'utf8'),w)
 const stack=(x0,y0)=>{const d=new Uint8Array(13*12544);for(let j=0;j<13;j++){const a=picture(0,0,j%3);for(let y=y0;y<y0+14;y++)a.fill(255,y*112+x0,y*112+x0+14);d.set(a,j*12544)}return d}
 assert.equal(w.liveHistoryStart(stack(48,88),6),-1)
 assert.ok(w.liveHistoryStart(stack(48,88),6,true)>=0)
 assert.equal(w.liveHistoryStart(stack(48,44),6,true),-1)
})
