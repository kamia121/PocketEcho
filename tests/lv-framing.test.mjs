import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const code=n=>readFileSync(new URL('../public/'+n,import.meta.url),'utf8')
const env=vm.createContext({Float32Array,Uint8Array})
vm.runInContext('self=globalThis;'+code('worker.js'),env)
const stacks=[0,1,2,3].map(i=>Array(13).fill(i))

// Stand-in tracer: outline the bright blob it is shown, as FrameTracer would.
function tracer(noise=()=>0){
 return async(x,n)=>{
  const out=new Float32Array(n*84)
  for(let r=0;r<n;r++){
   let l=112,t=112,b=-1,rr=-1
   for(let y=0;y<112;y++)for(let c=0;c<112;c++)if(x[(r*13+6)*12544+y*112+c]>.5){l=Math.min(l,c);rr=Math.max(rr,c);t=Math.min(t,y);b=Math.max(b,y)}
   if(b-t<6){out.fill(NaN,r*84,r*84+84);continue}
   const cx=(l+rr)/2+1,H=b-t,W=(rr-l)/2,p=[cx,112-t]
   for(let i=1;i<=40;i++){const j=Math.min(i,41-i)/20;p.push(cx+(i<=20?-1:1)*W*Math.sin(Math.PI*(.15+.7*j))+noise(r,i),112-t-H*j)}
   p.push(cx,112-b);out.set(p,r*84)
  }
  return out
 }
}
function scene(w,h,cx,cy,axis){
 const data=new Uint8Array(4*w*h)
 for(let f=0;f<4;f++)for(let y=0;y<h;y++)for(let x=0;x<w;x++)
  if(((x-cx)/(axis*.28))**2+((y-cy)/(axis/2))**2<1)data[f*w*h+y*w+x]=220
 return {data,w,h,stacks}
}
test('frames the same LV in landscape, portrait, off centre, near and far',async()=>{
 for(const [w,h,cx,cy,axis] of [[448,252,220,90,95],[448,252,120,150,60],[252,448,120,190,80],[252,448,130,330,70],[252,448,120,150,150],[300,300,150,130,110]]){
  const box=await env.locateLV(scene(w,h,cx,cy,axis),tracer())
  assert(box,[w,h,cx,cy,axis].join())
  assert(Math.abs(box.x+box.side/2-cx)<axis*.1&&Math.abs(box.y+box.side/2-cy)<axis*.1)
  assert(Math.abs(axis/box.side*112-52)<6)
 }
})
test('one stray wall point is tolerated, and blank or disagreeing traces give no crop',async()=>{
 const s=scene(448,252,220,90,95)
 assert(await env.locateLV(s,tracer((r,i)=>i===16?60:0)))
 assert.equal(await env.locateLV({...s,data:new Uint8Array(s.data.length)},tracer()),null)
 let k=0
 assert.equal(await env.locateLV(s,async(x,n)=>{const p=await tracer()(x,n);for(let i=0;i<p.length;i+=2)p[i]+=(k++%7)*30;return p}),null)
})
test('failed beats stay out of the reported EF, while the raw median is kept for records',()=>{
 const good=[56,91]
 for(let i=1;i<=40;i++){const j=Math.min(i,41-i);good.push(56+(i<=20?-1:1)*15*Math.sin(j*Math.PI/40),91-j*3)}
 good.push(56,31)
 const bad=good.slice();for(const i of [12,30])bad[2*i]=105
 const beat=(ef,p=good)=>({ed:3,es:17,ef,pointsED:p,pointsES:p})
 const r=env.assess({beats:[beat(86,bad),beat(70,bad),beat(21)]},50)
 assert.equal(r.kept,21);assert.equal(r.ef,70);assert.equal(r.grade,'red')
 assert.match(r.reason,/2 failed beats left out/)
 const none=env.assess({beats:[beat(86,bad),beat(70,bad)]},50)
 assert.equal(none.kept,null);assert.equal(none.grade,'red');assert.match(none.reason,/raw value only/)
 const clean=env.assess({beats:[beat(20),beat(21),beat(22)]},50)
 assert.equal(clean.grade,'green');assert.equal(clean.kept,21)
})
test('a beat whose EF depends on a small shift of the picture is flagged',async()=>{
 const shape=w=>{const p=[56,91];for(let i=1;i<=40;i++){const j=Math.min(i,41-i);p.push(56+(i<=20?-1:1)*w*Math.sin(j*Math.PI/40),91-j*3)}return p.concat(56,31)}
 for(const wobble of [0,5]){
  let k=0
  const session={inputNames:['x'],run:async()=>({points:{data:Float32Array.from([...shape(18),...shape(15-(k++%2)*wobble)])}})}
  const r={T:50,beats:[{ed:3,es:17,ef:0}]}
  const data=new Uint8Array(50*12544)
  for(let t=0;t<50;t++)for(let y=22;y<82;y++)for(let x=0;x<112;x++)data[t*12544+y*112+x]=Math.abs(x-55)<17*Math.sin((y-21)/3/20*Math.PI/2)?30:170
  await env.steadyPairs(r,data,50,{beattracer:session},class{constructor(t,d,s){this.data=d;this.dims=s}},env.SimpsonEF)
  env.assess(r,50)
  assert.equal(k,5);assert.equal(r.beats[0].flag,wobble>0)
  assert(wobble?r.beats[0].spread>10:r.beats[0].spread<.01)
 }
})
test('a beat traced through a one-sided shadow is left out of the EF',()=>{
 const shape=[56,91];for(let i=1;i<=40;i++){const j=Math.min(i,41-i);shape.push(56+(i<=20?-1:1)*16*Math.sin(j*Math.PI/40),91-j*3)}
 shape.push(56,31)
 const image=haze=>{const a=new Uint8Array(12544)
  for(let y=0;y<112;y++)for(let x=0;x<112;x++){
   const w=16*Math.sin(Math.max(0,Math.min(20,(y-21)/3))*Math.PI/40)
   a[y*112+x]=Math.abs(x-55)>=w?170:30
   if(haze&&x>55)a[y*112+x]=30+Math.min(1,(x-56)/45)*90
  }
  return a}
 assert(env.wallBalance(shape,image(false))>.8)
 assert(env.wallBalance(shape,image(true))<.55)
 assert.equal(env.wallBalance(shape,new Uint8Array(12544)),0)
 const beat=(ef,balance)=>({ed:3,es:17,ef,balance,pointsED:shape,pointsES:shape})
 const r=env.assess({beats:[beat(43,.3),beat(31,.4),beat(24,.8)]},50)
 assert.equal(r.kept,24);assert.equal(r.ef,31)
 assert.match(r.reason,/possible shadow/)
 assert.equal(env.assess({beats:[beat(43,.3)]},50).kept,null)
 const partial=shape.slice();partial[2*20]-=14
 const only=env.assess({beats:[beat(43,.3),{...beat(25,.8),pointsED:partial}]},50)
 assert.deepEqual([...only.beats[1].issues],['ED partial wall · unsafe base omitted'])
 assert.equal(only.kept,25);assert.equal(only.grade,'red');assert.match(only.reason,/both walls clear but a partial base/)
})
test('EF groups follow the kept value and say when nothing can be trusted',()=>{
 const src=code('app.js'),i=src.indexOf('function efGroup(')
 const group=vm.runInNewContext(src.slice(i,src.indexOf('\n}\n',i)+3)+';efGroup')
 assert.deepEqual([12,29.9,30,49.9,50,70].map(group),['Severe','Severe','Moderate','Moderate','Normal','Normal'])
 for(const x of [null,undefined,NaN,-5,120])assert.equal(group(x),"Can't tell")
})
