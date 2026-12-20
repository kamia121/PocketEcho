import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
function camera(folder='public'){
 const app=read(folder+'/app.js')
 const nodes={},timers=new Map(),requests=[]
 let now=0,level=40
 const $=id=>nodes[id]??={textContent:'',hidden:true,removeAttribute(){}}
 const v={currentTime:0,videoWidth:640,videoHeight:480,readyState:4}
 const env=vm.createContext({
  $,v,worker:null,terminateJob:null,rvSaving:false,borderLive:false,liveURL:'',ageTick:0,loopTick:0,
  performance:{now:()=>now},document:{createElement:()=>({getContext:()=>({})})},
  Worker:class{postMessage({end,seq,data}){requests.push({end,seq,length:data.length})}terminate(){}},
  setInterval(fn,ms){timers.set(ms,fn);return ms},clearInterval:ms=>timers.delete(ms),
  frame:()=>new Uint8Array(12544).fill(level),gray:a=>a,hotspots:()=>[],
  tools(){},layoutViewer(){},liveStill(){},sendAssets:async()=>{}
 })
 const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)))
 vm.runInContext(part('function lightFor(','function resetAI(')+part('function clearLiveReadout()', 'function liveStill(')+part('function beginLive()', "$('startLive').onclick="),env)
 env.beginLive()
 const w=env.worker,send=data=>w.onmessage({data})
 send({type:'ready'})
 const tick=(ms=50,move=true)=>{
  now+=ms
  if(move)v.currentTime=now/1000
  timers.get(25)()
  timers.get(250)()
 }
 const advance=n=>{for(let i=0;i<n;i++)tick()}
 const finish=(ef,extra={})=>send({...requests.at(-1),ef,grade:'green',detail:'test',pair:{},...extra})
 return {env,$,v,requests,send,advance,tick,finish,cut(){level=190;tick()}}
}

for(const folder of ['public','dist/rc']){
 test(folder+' shows the first complete estimate and retains it through progress until replacement',()=>{
  const {advance,requests,finish,$,send}=camera(folder)
  advance(2)
  assert.equal(requests.length,0)
  assert.equal($('liveNumber').textContent,'')
  advance(59)
  assert.equal(requests[0].length,150*12544)
  finish(56.1)
  assert.equal($('liveNumber').textContent,'EF 56.1%')
  assert(!$('liveReadout').hidden)
  advance(24)
  assert.equal(requests.length,2)
  send({type:'progress',stage:'frames',f:.4,seq:requests[1].seq,count:60,total:150})
  assert.match($('liveAge').textContent,/Updating · 1.2 s ago/)
  assert.equal($('liveNumber').textContent,'EF 56.1%')
  finish(48.3,{grade:'yellow'})
  assert.equal($('liveNumber').textContent,'EF 48.3%')
  assert.match($('liveLabel').textContent,/Limited/)
 })
}
test('a brief gap preserves the dated result, rejects outstanding work and refills a full buffer',()=>{
 const {advance,tick,finish,requests,$}=camera()
 advance(61);finish(62);advance(24)
 tick(220,false)
 assert.match($('liveAge').textContent,/Reacquiring/)
 finish(33)
 assert.equal($('liveNumber').textContent,'EF 62.0%')
 advance(60)
 assert.equal(requests.length,2)
 advance(1)
 assert.equal(requests.length,3)
 finish(58)
 assert.equal($('liveNumber').textContent,'EF 58.0%')
})
test('a scene cut, resize, sustained pause, expiration or stop clears the value',()=>{
 for(const event of ['cut','resize','pause','expiry','stop']){
  const {env,v,advance,tick,finish,$,cut}=camera()
  advance(61);finish(55);advance(24)
  if(event==='cut'){tick(210,false);cut()}
  if(event==='resize'){v.videoWidth=480;tick()}
  if(event==='pause'){v.readyState=0;tick(501,false)}
  if(event==='expiry')advance(278)
  if(event==='stop')env.stopLive()
  assert.equal($('liveNumber').textContent,'',event)
  assert($('liveReadout').hidden,event)
  if(event!=='expiry'){finish(81);assert($('liveReadout').hidden,event)}
 }
})
test('flagged live estimates show the new raw number with a warning and expire on time',()=>{
 for(const reply of [{grade:'red'},{pair:null}]){
  const {advance,finish,$}=camera()
  advance(61);finish(55);advance(24);finish(46,reply)
  assert.equal($('liveNumber').textContent,'EF 46.0%')
  assert.match($('liveLabel').textContent,/Unreliable/)
  advance(301)
  assert($('liveReadout').hidden)
 }
})
test('blank, failed and delayed results clear the estimate',()=>{
 for(const reply of [{detail:'Possible blank or frozen input'},{ef:NaN},{reason:'failed'},{end:-16000}]){
  const {advance,finish,$}=camera()
  advance(61);finish(55);advance(24);finish(46,reply)
  assert(!/\d/.test($('liveNumber').textContent))
 }
})

test('slow processing keeps only labeled history until the next completed window',()=>{
 const {advance,finish,$}=camera()
 advance(61);advance(210);finish(64.2)
 advance(100)
 assert.equal($('liveNumber').textContent,'EF 64.2%')
 assert.equal($('liveLabel').textContent,'Previous · Not live')
 assert.match($('liveAge').textContent,/Updating · 15.5 s ago/)
 assert.match($('liveEF').textContent,/Previous EF 64.2%/)
 assert($('still').hidden)
 advance(105);finish(53.7)
 assert.equal($('liveNumber').textContent,'EF 53.7%')
 assert.doesNotMatch($('liveLabel').textContent,/Previous/)
 assert.match($('liveEF').textContent,/^EF 53.7%$/)
})
test('history is bounded and discarded on interruptions, bad results and loss of view',()=>{
 for(const reason of ['pause','cut','slow','failed','stop']){
  const {env,advance,finish,tick,$,cut}=camera()
  advance(61);advance(210);finish(64.2);advance(100)
  assert.equal($('liveReadout').className,'previous')
  if(reason==='pause')tick(240,false)
  if(reason==='cut')cut()
  if(reason==='slow')advance(201)
  if(reason==='failed')finish(50,{reason:'failed'})
  if(reason==='stop')env.stopLive()
  assert.equal($('liveNumber').textContent,'',reason)
  assert($('liveReadout').hidden,reason)
 }
})
