import {assets,setup} from './runtime.mjs'
import {fixed} from './fixed.mjs'
import {sample,summarize} from './analysis.mjs'
import {keyFor,seal,code,validCode,openDB,write,all} from './store.mjs'
const $=id=>document.getElementById(id)
const video=$('video')
const canvas=document.createElement('canvas');canvas.width=canvas.height=112
const ctx=canvas.getContext('2d',{willReadFrequently:true})

let db,build,key,model,worker,mode,online=false,busy=false,active=null,localRecords=[],requesting=false
let stream,objectURL,stopCapture,task=0
const text=(msg,error=false)=>{$('status').textContent=msg;$('status').classList.toggle('error',error)}
function request(body,timeout=150000){
 const w=worker
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>fail(),timeout)
  const clear=()=>{clearTimeout(timer);w.onmessage=null;w.onerror=null}
  const fail=()=>{clear();w.terminate();online=false;reject(Error('worker'))}
  w.onerror=fail
  w.onmessage=e=>{
   if(e.data.type==='progress')return
   if(e.data.type==='error'){fail();return}
   clear();resolve(e.data)
  }
  w.postMessage(body)
 })
}
let local
async function boot(){
 local=await assets(t=>$('ready').textContent=t)
 $('build').textContent=local.build.tag+' · '+local.build.id.slice(0,10)
 $('ready').textContent='Offline files ready'
 $('provision').disabled=false
}
async function configure(file){
 const config=await setup(file,local.build)
 build={...local.build,...config}
 model=config.model
 const pack=local.pack
 db=await openDB()
 key=await keyFor(build)
 await seal(key,{test:true},{status:'self-test'})
 worker=new Worker('./worker.js')
 const r=await request({type:'boot',pack},60000)
 if(r.type!=='ready')throw Error('worker')
 $('setupBox').hidden=true
 $('locked').hidden=false
 await update()
 online=true
 $('ready').textContent='Model, storage and offline cache verified'
 newPair()
 text('Choose a method to begin. Both arms use the same study code.')
}
function cleanup(){
 if(stream)stream.getTracks().forEach(t=>t.stop())
 stream=null
 video.pause();video.srcObject=null;video.removeAttribute('src');video.load()
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL=null
 ctx.clearRect(0,0,112,112)
 $('stage').hidden=true;$('start').hidden=true;$('cancel').hidden=true
 $('upload').value=''
}
const slot=(s,m)=>s+'/'+m
function refresh(){
 const s=$('code').value
 const has=m=>localRecords.find(r=>r.slot===slot(s,m))
 for(const k of ['file','cam']){
  const r=has(k)
  $(k+'State').textContent=r?(r.meta.state==='started'?'Incomplete':'Recorded'):'Pending'
  $(k+'arm').disabled=!online||busy||requesting||!!r
  $(k+'arm').setAttribute('aria-pressed',String(mode===k))
 }
 $('choose').disabled=!online||busy||requesting||!$('confirm').checked||!!has(mode)
 $('confirm').disabled=busy||requesting;$('repeat').disabled=busy||requesting
 $('new').disabled=$('join').disabled=!online||busy||requesting
 $('work').hidden=!mode||!!has(mode)
 $('recent').disabled=busy||requesting
 $('save').disabled=!localRecords.length||busy||requesting
 const n=localRecords.filter(r=>r.meta.state==='started').length
 $('counts').textContent=localRecords.length+' saved arm records on this device · '+n+' started or interrupted.'
}
async function update(){
 const saved=await all(db)
 if(saved.some(r=>r.meta.build!==build.id))throw Error('previous release data')
 localRecords=saved
 const codes=Array.from(new Set(saved.map(r=>r.meta.code)))
 $('recent').hidden=!codes.length
 $('recent').replaceChildren(new Option('Resume a saved code',''),...codes.map(c=>new Option(c+' · '+saved.filter(r=>r.meta.code===c).length+'/2',c)))
 refresh()
}
function setCode(s){
 if(!validCode(s)||busy||requesting){text('Use a PocketEcho study code.',true);return}
 cleanup();mode=null;$('code').value=s;$('joinbox').hidden=true;$('entered').value='';$('confirm').checked=false
 refresh()
}
function newPair(){setCode(code())}
function select(k){
 if(busy||requesting||!online)return
 cleanup();mode=k;$('confirm').checked=false
 $('playback').hidden=k!=='cam';$('repeat').value='unknown'
 $('choose').hidden=false
 $('choose').textContent=k==='cam'?'Start camera':'Choose deidentified video'
 $('guide').textContent=k==='cam'?'Center the full ultrasound sector in the square. Keep the phone steady. Use a label-free display.':'Use a prepared .peclip for the digital study arm. MP4, MOV and WebM are for playback checks only. The square center crop must contain the entire sector.'
 text('One attempt per code and method. An interrupted attempt stays in the record.')
 refresh()
}
async function begin(){
 if(busy||!online||!mode||!$('confirm').checked)return false
 busy=true;refresh()
 const subject=$('code').value
 const meta={id:crypto.randomUUID(),code:subject,arm:mode,build:build.id,state:'started'}
 try{
  if(!validCode(subject))throw Error('code')
  const row={slot:slot(subject,mode),...await seal(key,meta,{status:'interrupted'})}
  await write(db,row)
  active=meta
  return true
 }catch(e){
  busy=false;active=null;await update()
  text(e.message==='duplicate'?'This method is already recorded.':'Storage unavailable. No recording started.',true)
  return false
 }
}
async function finish(result){
 const meta=active
 if(!meta)return
 active=null;cleanup();task++
 try{
  const header={...meta,state:'complete'}
  const row={slot:slot(meta.code,meta.arm),...await seal(key,header,result)}
  await write(db,row,true)
  await update()
  if(!localRecords.some(r=>r.meta.id===meta.id&&r.meta.state==='complete'))throw Error('storage')
  text('Attempt saved. Prediction hidden. Complete the other method or export.')
 }catch{
  online=false
  text('Could not verify final save. Export the interruption record and notify the coordinator.',true)
 }finally{
  busy=false;mode=null;$('confirm').checked=false
  if(!online)$('ready').textContent='Stopped · reload required'
  refresh()
 }
}
function frame(){
 const w=video.videoWidth,h=video.videoHeight,n=Math.min(w,h)
 if(n<64)throw Error('resolution')
 ctx.drawImage(video,(w-n)/2,(h-n)/2,n,n,0,0,112,112)
 const rgba=ctx.getImageData(0,0,112,112).data,gray=new Uint8Array(12544)
 for(let i=0;i<gray.length;i++)gray[i]=(rgba[4*i]+rgba[4*i+1]+rgba[4*i+2])/3
 return {gray,hot:window.hotspots(rgba).length>0}
}
function collect(camera){
 return new Promise(resolve=>{
  let frames=[],times=[],startTime=null,handler,ended=false,deadline
  const width=video.videoWidth,height=video.videoHeight
  const finishCapture=(reason=null,duration=0)=>{
   if(ended)return
   ended=true
   clearTimeout(deadline)
   if(handler!==undefined)video.cancelVideoFrameCallback(handler)
   video.onended=video.onerror=null;stopCapture=null
   const base={width,height,nativeFrames:times.length,durationMs:Math.round(duration*1000)}
   let sampled
   try{sampled=reason?{status:reason}:sample(frames,times,duration)}catch{sampled={status:'invalid_frame'}}
   frames=[];times=[]
   resolve({sampled,base})
  }
  stopCapture=()=>finishCapture('interrupted')
  deadline=setTimeout(()=>finishCapture('timeout'),11000)
  video.onended=()=>finishCapture(null,Math.min(video.duration||0,4))
  video.onerror=()=>finishCapture('decode_failed')
  if(!video.requestVideoFrameCallback){finishCapture('unsupported_browser');return}
  const step=(_now,meta)=>{
   if(ended)return
   if(startTime===null)startTime=camera?meta.mediaTime:0
   const t=meta.mediaTime-startTime
   if(!Number.isFinite(t)||t<0||width!==video.videoWidth||height!==video.videoHeight){finishCapture('unstable_source');return}
   if(t>=4){finishCapture(null,4);return}
   if(!times.length||t>times.at(-1)){
    try{frames.push(frame());times.push(t)}catch{finishCapture('decode_failed');return}
   }
   if(frames.length>520){finishCapture('sampling_gap');return}
   handler=video.requestVideoFrameCallback(step)
  }
  handler=video.requestVideoFrameCallback(step)
  if(!camera)video.play().catch(()=>finishCapture('decode_failed'))
 })
}
async function acquire(camera){
 if(!active||stopCapture)return
 text('Sampling the loop. Keep this page in view.')
 $('start').hidden=true;$('cancel').hidden=false
 const {sampled,base}=await collect(camera)
 base.source=camera?'camera':'playback'
 if(camera)base.repeat=$('repeat').value
 await processInput(sampled,base)
}
async function processInput(sampled,base){
 cleanup()
 if(!active)return
 if(sampled.status!=='ok'){await finish({...base,status:sampled.status});return}
 text('Processing locally. Keep this page open.')
 try{
  const res=await request({type:'recorded',T:sampled.T,data:sampled.data})
  sampled.data.fill(0)
  const outcome=summarize(res.result,sampled.glare,model,build)
  await finish({...base,sampledFrames:sampled.T,...outcome})
 }catch{await finish({...base,status:'inference_failed'})}
}
async function prepareCamera(){
 if(!await begin())return
 const ticket=++task
 text('Waiting for camera access.')
 $('cancel').hidden=false
 try{
  const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:50}},audio:false})
  if(ticket!==task||!active){s.getTracks().forEach(t=>t.stop());return}
  stream=s;video.srcObject=s;$('stage').hidden=false
  s.getVideoTracks()[0].onended=()=>{if(active){if(stopCapture)stopCapture();else finish({status:'camera_failed'})}}
  await video.play()
  if(!active||ticket!==task)return
  $('choose').hidden=true;$('start').hidden=false
  text('Center the sector and tap Record.')
 }catch{if(ticket===task)await finish({status:'camera_failed'})}
}
async function digital(file){
 if(!file||!await begin())return
 const ticket=++task
 text('Opening local clip.')
 try{
  if(file.name.toLowerCase().endsWith('.peclip')){
    const {sampled,base}=await fixed(file,window.hotspots)
    base.source='fixed'
    await processInput(sampled,base)
    return
  }
  objectURL=URL.createObjectURL(file)
  await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>fail(Error('decode')),12000)
   const settle=fn=>{clearTimeout(timer);video.onloadeddata=video.onerror=null;fn()}
   video.onloadeddata=()=>settle(ok)
   video.onerror=()=>settle(fail)
   video.src=objectURL;video.load()
  })
  if(ticket!==task||!active)return
  if(!Number.isFinite(video.duration)||video.duration<=0){await finish({status:'decode_failed'});return}
  $('stage').hidden=false
  await acquire(false)
 }catch{if(ticket===task)await finish({status:'decode_failed'})}
}
async function download(){
 await update()
 if(!localRecords.length)return
 const list=localRecords.map(({slot,...sealed})=>sealed)
 const blob=new Blob([JSON.stringify({schema:1,build:build.id,records:list})],{type:'application/json'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='PocketEcho-'+build.tag+'-'+crypto.randomUUID().slice(0,8)+'.json'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 text('Export requested. Verify the saved file before leaving. Records are retained here.')
}
$('recent').onchange=()=>{if($('recent').value)setCode($('recent').value)}
$('new').onclick=()=>{newPair();text('New code. Keep the same code for both arms.')}
$('join').onclick=()=>{$('joinbox').hidden=!$('joinbox').hidden}
$('joinbox').onsubmit=e=>{e.preventDefault();if(!busy){const s=$('entered').value.trim().toUpperCase();setCode(s);if(validCode(s))text('Code accepted. Check the code on both devices.')}}
$('filearm').onclick=()=>select('file');$('camarm').onclick=()=>select('cam')
$('confirm').onchange=refresh
$('choose').onclick=()=>{if(mode==='cam')prepareCamera();else $('upload').click()}
$('upload').onchange=()=>digital($('upload').files[0])
$('start').onclick=()=>acquire(true)
$('cancel').onclick=()=>{if(stopCapture)stopCapture();else finish({status:'cancelled'})}
$('save').onclick=()=>download().catch(()=>text('Export failed. Retain this browser session.',true))
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){if(stopCapture)stopCapture();else if(stream)finish({status:'interrupted'})}})
window.onpagehide=()=>{task++;active=null;cleanup();worker?.terminate()}
window.onpageshow=e=>{if(e.persisted)location.reload()}
$('provision').onclick=()=>$('settings').click()
$('settings').onchange=async()=>{
 $('provision').disabled=true
 try{
  await configure($('settings').files[0])
 }catch(error){
  online=false;worker?.terminate()
  $('setupBox').hidden=false;$('locked').hidden=true
  $('setupStatus').textContent=error.message==='This setup file does not match the study release.'?error.message:'Setup failed. Verify the file, browser storage and study version.'
  $('provision').disabled=false
 }finally{$('settings').value=''}
}
boot().catch(e=>{$('ready').textContent=e.message||'Setup failed. Reload online.'})
