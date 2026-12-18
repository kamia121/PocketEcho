import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
const app=read('app.js')
const start=app.indexOf('const cameraHints=')
const core=app.slice(start,app.indexOf('let previewGuide=',start))
const api=vm.createContext({performance})
for(const name of ['gray','square','hotspots']){
 const at=app.indexOf('function '+name+'(')
 vm.runInContext(app.slice(at,app.indexOf('\n}',at)+2),api)
}
vm.runInContext(core,api)

// Two different radii simulate local contraction while the frame stays put.
function sample(t,{cx=56,cy=56,size=21,glare=false,shift=0}={}){
 const px=new Uint8Array(112*112*4)
 for(let y=0;y<112;y++)for(let x=0;x<112;x++){
  const d=Math.hypot(x-cx-shift,y-cy)
  let value=d>=size?2:(d<size*(t%2 ? .52 : .8)?18:165)
  if(glare&&Math.hypot(x-45,y-38)<6)value=255
  px.fill(value,4*(y*112+x),4*(y*112+x)+3)
 }
 return px
}

test('framing ignores square padding and heartbeat motion',()=>{
 for(const [w,h,params,result] of [
  [640,360,{},'steady'],[360,640,{},'steady'],
  [640,360,{size:8},'small'],[360,640,{cy:78},'center'],
  [640,360,{cx:26},'center'],[360,640,{cx:32},'edge']
 ]){
  const update=api.cameraGuide()
  let key
  for(let i=0;i<5;i++)key=update(sample(i,params),w,h,i*.35)
  assert.equal(key,result,JSON.stringify(params))
 }
})

test('whole frame movement produces a separate cue',()=>{
 for(const shift of [3,10]){
  const update=api.cameraGuide()
  let key
  for(let i=0;i<4;i++)key=update(sample(0,{shift:i%2?shift:0}),112,112,.35*i)
  assert.equal(key,'shake')
 }
})

test('warnings remain readable for three seconds across stalls and alternating cues',()=>{
 const cue=api.cameraCue()
 assert.equal(cue('glare',0),'wait')
 assert.equal(cue('glare',350),'glare')
 for(const [i,k] of ['shake','shake','wait','paused','steady','steady','steady','steady'].entries())
  assert.equal(cue(k,700+i*350),'glare')
 assert.equal(cue('steady',3500),'steady')
 assert.equal(cue('glare',3850),'steady')
 assert.equal(cue('steady',4200),'steady')
 assert.equal(cue('shake',4550),'steady')
 assert.equal(cue('shake',4900),'shake')
 for(let i=0;i<12;i++)assert.equal(cue(i%2?'center':'small',5250+350*i),'shake')
 assert.equal(cue('small',10000),'wait')
})
test('a repeated frame, time gap or rotation cannot carry motion to the next observation',()=>{
 const tick=api.cameraObserver()
 const frame=sample(0,{size:32})
 assert.equal(tick(frame,112,112,.35),'wait')
 assert.equal(tick(frame,112,112,.35),'paused')
 assert.equal(tick(frame,112,112,.7),'wait')
 assert.equal(tick(frame,112,112,2),'wait')
 assert.equal(tick(frame,112,64,2.35),'wait')
 assert.equal(tick(null,112,64,2.7),'paused')
 assert.equal(tick(new Uint8Array(112*112*4).fill(35),112,64,3),'contrast')
 assert.equal(tick(frame,112,112,3.35),'wait')
 assert.equal(tick(frame,112,112,3.7),'still')
})
test('find a clean middle or late segment independently of model output',()=>{
 const find=(from,to,limit=4)=>api.steadyRange(Array.from({length:41},(_,i)=>({
  t:i/4,key:i/4>from&&i/4<=to?'steady':i/4<=from?'glare':'shake'
 })),10,limit)
 assert.equal(find(3,7).start,3)
 assert.equal(find(3,7).length,4)
 assert.equal(find(6,10).start,6)
 assert.equal(find(6,10,2).length,2)
 assert.equal(find(6,10,3).length,3)
 assert.equal(find(3,5.25).length,2)
 assert.equal(find(0,0),null)
 assert.equal(api.steadyRange([0,.35,.7,5,5.35,9,9.35].map(t=>({t,key:'steady'})),10,4),null)
})
test('phone camera hints share one row, leave all controls usable and stop outside preview',t=>{
 if(!process.env.CI&&!process.env.CHROME_BIN)return t.skip('Run in CI or set CHROME_BIN')
 const dir=mkdtempSync(join(tmpdir(),'pocket-echo-camera-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'preview.html')
 const markup='<style>'+read('style.css')+'</style><body><header>'+
  read('index.html').split('<header>')[1].split('<script')[0]
 // Run the real page offline with a synthetic source. No camera permission
 // request, network, model download, worker or media file is needed.
 const scripts=['motion.js','chambers.js','viewer.js'].map(read).join('\n')+
  '\n'+app.slice(0,app.lastIndexOf('offlineCheck()'))
 const checks=`
  Object.defineProperties(v,{videoWidth:{value:720},videoHeight:{value:1280}})
  stream={getTracks:()=>[]};tools();render()
  const rect=id=>$(id).getBoundingClientRect()
  const check=(ok,key)=>{if(!ok)throw Error(innerWidth+' '+key)}
  window.sweep=()=>{
   window.scrollTo(0,innerHeight===320?82:0)
   resetZoom();render()
   const y=rect('play').top,scroll=scrollY
   for(const key in cameraHints){
    showCameraHint(key)
    const line=rect('source')
    check(line.height<=42&&line.bottom<=innerHeight&&line.top>=rect('play').bottom,key+' size')
    check(rect('play').top===y&&scrollY===scroll&&document.documentElement.scrollWidth<=innerWidth,key+' jump')
    for(const id of ['play','startLive','startBorder','cam']){
     const b=rect(id)
     check(b.width>=44&&b.height>=44&&b.top>=0&&b.bottom<=innerHeight,id+' bounds')
     check($(id).contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),id+' touch')
    }
   }
   cinema(true);render();showCameraHint('glare')
   check($('viewInfo').textContent.startsWith(cameraHints.glare),'footer')
   cinema(false);render()
  }
  window.finish=()=>{
   check($('play').textContent==='Record 10 s','record label')
   for(const state of ['record','wall','live']){
    if(state==='record')rec={state:'recording'}
    else {worker={};borderLive=state==='wall'}
    tools()
    check(!previewGuide&&!$('source').classList.contains('rating'),state)
    if(state==='record')check(!$('source').textContent.includes('A4C'),'record all views')
    rec=worker=null;borderLive=false;tools()
    check(previewGuide&&$('source').textContent===cameraHints.wait,state+' restart')
   }
   release()
   check(!previewGuide&&!$('source').textContent&&!$('source').hasAttribute('role'),'discard')
   const samples=Array.from({length:41},(_,i)=>({t:i/4,key:i>12&&i<=28?'steady':'shake'}))
   Object.defineProperties(v,{duration:{value:10},readyState:{value:2}})
   url='fixture';pendingCapture={samples,elapsed:10};adoptCapture();showRange(true)
   check(scanRange().start===3&&scanRange().length===4&&$('interval').textContent.includes('Auto'),'auto')
   check(scanRange('rv').length===2&&scanRange('atria').length===3&&scanRange('psax-manual').start===3,'separate ranges')
   $('rangeReset').click()
   check(scanRange().start===8&&!$('interval').textContent.includes('Auto'),'original preset')
   release()
   check(!rangeSamples&&!pendingCapture&&!clipRanges.size,'clear samples')
  }`
 writeFileSync(file,`<!doctype html><iframe></iframe><output></output><script>
 const frame=document.querySelector('iframe'),doc=frame.contentDocument
 try{
  doc.open();doc.write('<!doctype html>'+${JSON.stringify(markup)});doc.close()
  frame.contentWindow.eval(${JSON.stringify(scripts+'\n'+checks)})
  for(const [w,h] of [[320,568],[344,800],[375,667],[390,844],[430,932],[568,320],[844,390]]){
   frame.width=w;frame.height=h;frame.getBoundingClientRect()
   frame.contentWindow.sweep()
  }
  frame.contentWindow.finish()
  document.querySelector('output').textContent='ok'
 }catch(e){document.querySelector('output').textContent=e.message}
 </script>`)
 const out=execFileSync(process.env.CHROME_BIN||'google-chrome',['--headless','--disable-background-networking',
  '--no-first-run','--user-data-dir='+dir,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']})
 assert.equal(out.match(/<output>(.*?)<\/output>/)?.[1],'ok')
})
