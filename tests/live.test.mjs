import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const size=112*112
function frame(dx=0){
 const a=new Uint8Array(size)
 for(let y=12;y<100;y++)for(let x=12;x<100;x++){
  const r=Math.hypot((x-56-dx)*1.7,y-56)
  a[y*112+x]=r<26?20:r<36?130:45
 }
 return a
}
function stack(history){
 const data=new Uint8Array(13*size)
 for(let j=0;j<13;j++)data.set(history.at(Math.min(j-6,0)-1)??history[0],j*size)
 return data
}
function worker(){
 const replies=[],inputs=[],p=[56,91]
 for(let k=1;k<=40;k++){
  const j=Math.min(k,41-k)
  p.push(56+(k<=20?-1:1)*Math.min(15,j*3),91-3*j)
 }
 p.push(56,31)
 const ctx=vm.createContext({postMessage:m=>replies.push(m),ort:{Tensor:class{
  constructor(type,data){this.data=data}
 }},session:{inputNames:['x'],run:async ({x})=>{
  inputs.push(x.data)
  return {points:{data:new Float32Array(p)}}
 }}})
 vm.runInContext('self=globalThis;'+fs.readFileSync(new URL('../public/worker.js',import.meta.url),'utf8')+';models={frametracer:session}',ctx)
 return {inputs,async send(data){
  const seq=replies.length+1
  await ctx.onmessage({data:{type:'border',seq,data}})
  assert.equal(replies.length,seq)
  const r=replies.at(-1)
  assert.equal(r.type,'border',r.message)
  assert.equal(r.seq,seq)
  assert.equal(r.points.length,84)
  assert.equal(r.ef,undefined)
  return r.depth
 }}
}
test('live preview ignores future padding and withholds blank, glare, frozen and cut frames',async t=>{
 const w=worker(),motion=Array.from({length:7},(_,i)=>frame(i-3))
 const glare=frame()
 for(let y=40;y<50;y++)glare.fill(255,y*112+48,y*112+58)
 const blank=new Uint8Array(size)
 blank.fill(255,0,112)
 const cut=frame().map(v=>255-v)
 for(const dropout of [blank,glare,cut]){
  assert.equal(await w.send(stack([...motion,dropout])),0)
  assert.equal(await w.send(stack([...motion,dropout,frame()])),0)
  assert.equal(await w.send(stack([...motion,dropout,frame(),frame(1)])),20)
  const input=w.inputs.at(-1)
  for(let j=0;j<5;j++)assert.deepEqual(input.subarray(j*size,(j+1)*size),input.subarray(5*size,6*size))
 }
 assert.equal(await w.send(stack([...motion,frame(3),frame(3),frame(3)])),0)
 assert.equal(await w.send(stack([...motion,frame(3)])),20)
 assert.equal(w.inputs.length,4)
 t.diagnostic('All 3 disruptions withheld. Recovery at the second moving sample after each disruption.')
})
test('moving samples keep their order, with no dropped responses',async t=>{
 const w=worker(),times=[],history=[]
 let lost=0
 for(let i=0;i<40;i++){
  history.push(frame(Math.round(5*Math.sin(i*.5))))
  if(i<6)continue
  const data=stack(history),start=performance.now()
  if(!await w.send(data))lost++
  times.push(performance.now()-start)
  assert.ok(w.inputs.at(-1).every((v,j)=>v===Math.fround(data[j]/255)))
 }
 times.sort((a,b)=>a-b)
 t.diagnostic('Withheld '+lost+'/'+times.length+' moving frames. Worker p95 with stub inference '+times[Math.floor(times.length*.95)].toFixed(2)+' ms.')
 assert.equal(lost,0)
})
