import {captureFrame,addDepth,snapshot} from './review.mjs'
import {assets} from './runtime.mjs'
import {sample} from './analysis.mjs'
import {fixed} from './fixed.mjs'
import {point,compareWidths,levels} from './motion.mjs'
const $=id=>document.getElementById(id),video=$('video')
const temp=document.createElement('canvas');temp.width=temp.height=112
const ctx=temp.getContext('2d',{willReadFrequently:true})
let worker,stream,url,task=0,stop=null,current=null,loop=0,lines=true,zoom=true,ready=false
const msg=(t,bad=false)=>{$('status').textContent=t;$('status').classList.toggle('error',bad)}
function buttons(mode){
 monitor.disabled=mode!=='idle'
 const preview=mode==='preview',idle=mode==='idle'
 $('stage').hidden=!['preview','collect'].includes(mode)
 $('record').hidden=!preview
 $('camera').hidden=$('choose').hidden=!idle
 $('camera').disabled=$('choose').disabled=!ready
 $('cancel').hidden=idle||mode==='score'
}
function release(){
 stream?.getTracks().forEach(t=>t.stop());stream=null
 video.onloadeddata=video.onerror=video.onended=null
 video.pause();video.srcObject=null;video.removeAttribute('src');video.load()
 if(url)URL.revokeObjectURL(url)
 url=null;$('file').value='';ctx.clearRect(0,0,112,112)
}
function request(body){
 return new Promise((resolve,reject)=>{
  const w=worker
  const timer=setTimeout(()=>fail(),150000)
  function clear(){clearTimeout(timer);w.onerror=w.onmessage=null}
  function fail(){clear();w.terminate();ready=false;reject(Error('Processing stopped. Reload to restart.'))}
  w.onerror=fail
  w.onmessage=e=>{
    if(e.data.type==='progress')return
    clear();resolve(e.data)
  }
  w.postMessage(body)
 })
}
function clean(){
 task++;stop?.();stop=null;release();pause()
 if(current)current.frames.fill(0)
 current=null
 for(const k of ['ed','es'])$(k).getContext('2d').clearRect(0,0,672,672)
 $('calibration').replaceChildren();$('edgeHelp').hidden=true;$('edge').textContent='Check edges'
 $('motion').replaceChildren();$('number').replaceChildren();$('number').hidden=true;$('review').hidden=true
 $('capture').hidden=false;buttons('idle')
}
async function boot(){
 const {build,pack}=await assets(s=>$('ready').textContent=s)
 $('version').textContent=build.tag+' · '+build.id.slice(0,8)
 worker=new Worker('./worker.js')
 const res=await request({type:'boot',pack})
 if(res.type!=='ready')throw Error('Worker failed to start')
 ready=true;$('ready').textContent='Verified · offline ready'
 buttons('idle');msg('Ready for a centered A4C loop. Processing stays on this device.')
}
const monitor=$('monitor')
function frameGuide(){
 $('stage').classList.toggle('monitor',monitor.checked)
 video.classList.toggle('landscape',video.videoWidth/video.videoHeight>=4/3)
}
monitor.onchange=frameGuide
video.addEventListener('loadedmetadata',frameGuide)
function capture(){return captureFrame(ctx,video,monitor.checked)}
function record(camera){
 return new Promise(resolve=>{
  const frames=[],times=[],w=video.videoWidth,h=video.videoHeight
  let id,done=false,first
  const end=(reason,t)=>{
    if(done)return
    done=true;stop=null;clearTimeout(timer)
    if(id!==undefined)video.cancelVideoFrameCallback(id)
    video.onerror=video.onended=null
    resolve(reason?{status:reason}:sample(frames,times,t))
  }
  const timer=setTimeout(()=>end('timeout'),11000)
  stop=()=>end('cancelled')
  video.onended=()=>end(null,Math.min(4,video.duration))
  video.onerror=()=>end('decode_failed')
  if(!video.requestVideoFrameCallback)return end('unsupported')
  function take(_,metadata){
    if(done)return
    if(first===undefined)first=camera?metadata.mediaTime:0
    const t=metadata.mediaTime-first
    if(!Number.isFinite(t)||w!==video.videoWidth||h!==video.videoHeight||frames.length>520)return end('unstable')
    if(t>=4)return end(null,4)
    try{if(!times.length||t>times.at(-1)){frames.push(capture());times.push(t)}}
    catch{return end('decode_failed')}
    id=video.requestVideoFrameCallback(take)
  }
  id=video.requestVideoFrameCallback(take)
  if(!camera)video.play().catch(()=>end('decode_failed'))
 })
}
async function process(ticket,prepared){
 if(ticket!==task)return
 release();buttons('score')
 if(prepared.status!=='ok'){
   clean();msg('Measurement unavailable. '+(prepared.status==='too_short'?'Use at least one second.':'Check motion, duration and framing.'),true);return
 }
 msg('Tracing the ventricular walls locally…')
 try{
  const {result:r,incomplete}=await request({type:'recorded',T:prepared.T,data:prepared.data})
  if(ticket!==task)return
  if(incomplete){clean();msg('No complete beat. Include two filling peaks with a contraction between them.',true);return}
  const item=snapshot(r,prepared)
  if(!item?.chosen){
    clean();msg(item?item.text+' · Unreliable. No drawable contour.':'Measurement unavailable. Check motion and framing.',true);return
  }
  const beats=item.displayable
  current={r,beats,frames:prepared.data,edges:false,ok:item.ok}
  if(item.canCalibrate)addDepth($('calibration'),item)
  $('beat').replaceChildren(...beats.map((b,i)=>new Option('Beat '+(i+1),i)))
  $('beat').value=String(Math.max(0,beats.indexOf(r.beats[r.first])))
  $('capture').hidden=true;$('review').hidden=false;lines=true;zoom=true
  redraw()
 }catch{clean();msg('Measurement unavailable. Reload the page and retry.',true)}
}
async function run(camera){
 const ticket=task
 buttons('collect');msg('Sampling up to four seconds. Keep this page visible.')
 const s=await record(camera)
 if(ticket===task)await process(ticket,s)
}
$('camera').onclick=async()=>{
 const ticket=++task
 buttons('opening');msg('Waiting for camera permission…')
 try{
   const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
   if(task!==ticket){s.getTracks().forEach(t=>t.stop());return}
   stream=s;video.srcObject=s;await video.play()
   if(task!==ticket)return
   buttons('preview');msg('Center the entire A4C sector, avoid glare and hold still.')
 }catch{if(task===ticket){clean();msg('Camera unavailable. Check permission or choose a teaching clip.',true)}}
}
$('choose').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 const file=$('file').files[0]
 if(!file)return
 const ticket=++task
 buttons('opening')
 try{
  if(file.name.toLowerCase().endsWith('.peclip')){
   const {sampled}=await fixed(file,window.hotspots)
   await process(ticket,sampled);return
  }
  url=URL.createObjectURL(file)
  await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>fail(Error()),12000)
   video.onloadeddata=()=>{clearTimeout(timer);ok()}
   video.onerror=()=>{clearTimeout(timer);fail(Error())}
   video.src=url;video.load()
  })
  if(ticket===task)await run(false)
 }catch{if(ticket===task){clean();msg('Could not read video. Use a supported MP4 or MOV.',true)}}
}
$('record').onclick=()=>run(true)
$('cancel').onclick=$('discard').onclick=()=>{clean();msg('Discarded. Ready for another loop.')}
const colors=['#6ee7cf','#ffcc63','#ed99ff']
function paint(id,t,p){
 const g=$(id).getContext('2d'),a=ctx.createImageData(112,112)
 for(let i=0;i<12544;i++){
   const v=current.frames[t*12544+i]
   a.data[4*i]=a.data[4*i+1]=a.data[4*i+2]=v;a.data[4*i+3]=255
 }
 const pair=selected()
 const arcs={ED:PocketEdges.arc(pair,'ED'),ES:PocketEdges.arc(pair,'ES')}
 const wall=['ED','ES'].flatMap(phase=>arcs[phase].map(i=>point(pair['points'+phase],i)))
 const arc=arcs[id==='ed'?'ED':'ES']
 const range=[0,1].map(k=>wall.length?[Math.min(...wall.map(q=>q[k])),Math.max(...wall.map(q=>q[k]))]:[0,112])
 const size=zoom&&arcs.ED.length&&arcs.ES.length?Math.min(112,Math.max(44,1.4*Math.max(...range.map(([a,b])=>b-a)))):112
 const [x,y]=range.map(([a,b])=>Math.max(0,Math.min(112-size,(a+b-size)/2)))
 const scale=672/size
 ctx.putImageData(a,0,0);g.drawImage(temp,x,y,size,size,0,0,672,672)
 if(!lines||!p||!arc.length)return
 function stroke(ids,col,w){
   g.beginPath()
   for(const i of ids){const [u,v]=point(p,i);g.lineTo((u-x)*scale,(v-y)*scale)}
   g.lineWidth=w;g.lineJoin='round';g.strokeStyle=col;g.stroke()
 }
 stroke(arc,'#0008',7);stroke(arc,'#ffffff',3)
 PocketEdges.closePhase(g,pair,id==='ed'?'ED':'ES',i=>{
  const [u,v]=point(p,i);return [(u-x)*scale,(v-y)*scale]
 },4)
 if(current.edges){
  const frame=current.frames.subarray(t*12544,(t+1)*12544)
  PocketEdges.draw(g,PocketEdges.classify(p,frame,(arc.length-1)/2),i=>{const [u,v]=point(p,i);return [(u-x)*scale,(v-y)*scale]},7)
 }else if(current.ok)levels.forEach(({disk},j)=>{stroke([disk,41-disk],'#0009',9);stroke([disk,41-disk],colors[j],5)})
}
const selected=()=>current.beats[+$('beat').value]
function pause(){
 cancelAnimationFrame(loop);loop=0;$('play').textContent='Play loop'
 $('es').parentElement.firstChild.textContent='End systole'
}
function draw(){
 const b=selected()
 paint('ed',b.ed,b.pointsED);paint('es',b.es,b.pointsES)
 const canZoom=b.traceDepth?.ED>0&&b.traceDepth?.ES>0
 $('zoom').disabled=!canZoom
 $('zoom').textContent=zoom&&canZoom?'Full frame':'Zoom LV'
 $('lines').textContent=lines?'Hide lines':'Show lines'
}
function redraw(){
 pause();draw()
 $('number').hidden=false
 $('phase').textContent=PocketEdges.note(selected())||'Teal joins the wall ends. Hide the lines to inspect the borders.'
 $('number').className=current.ok?current.r.grade:'unreliable'
 $('number').textContent=PocketDepth.efText(current.r)+(current.ok?' · Single-plane median across '+current.r.beats.length+' beats. Teaching only.':' · Unreliable. Raw estimate only. Check the tracing.')
 $('more').textContent='Hide EF'
 $('motion').hidden=$('widthNote').hidden=!current.ok
 if(!current.ok)return
 const ms=compareWidths(selected())
 const h=ms.map(({name,ed,es,delta,percent},i)=>'<tr><td><i class="'+['apical','mid','basal'][i]+'"></i>'+name+'</td><td>'+ed.toFixed(1)+'</td><td>'+es.toFixed(1)+'</td><td>'+delta.toFixed(1)+'</td><td>'+percent.toFixed(0)+'%</td></tr>').join('')
 $('motion').innerHTML='<table><tr><th>LV level</th><th>ED</th><th>ES</th><th>Δ px</th><th>Narrowing</th></tr>'+h+'</table>'
}
$('beat').onchange=redraw
$('zoom').onclick=()=>{zoom=!zoom;$('zoom').textContent=zoom?'Full frame':'Zoom LV';pause();draw()}
$('lines').onclick=()=>{lines=!lines;draw()}
$('play').onclick=()=>{
 if(loop){pause();draw();return}
 const t0=performance.now(),start=selected().ed
 $('play').textContent='Pause';$('es').parentElement.firstChild.textContent='Beat · ½ speed'
 const tick=now=>{
   if(!current)return
   const end=selected().nextEd??selected().es+1
   const duration=Math.max(1,end-start)
   const offset=Math.floor((now-t0)/40)%duration
   paint('es',start+offset,null)
   loop=requestAnimationFrame(tick)
 }
 loop=requestAnimationFrame(tick)
}
$('more').onclick=()=>{
 $('number').hidden=!$('number').hidden
 $('more').textContent=$('number').hidden?'Show EF':'Hide EF'
}
$('edge').onclick=()=>{
 pause();lines=true;current.edges=!current.edges
 $('edgeHelp').hidden=!current.edges
 $('edge').textContent=current.edges?'Hide edges':'Check edges'
 draw()
}
window.onpagehide=()=>{clean();worker?.terminate()}
window.onpageshow=e=>{if(e.persisted)location.reload()}
document.onvisibilitychange=()=>{if(document.hidden&&(stream||url)){clean();msg('Acquisition interrupted.',true)}}
boot().catch(e=>{$('ready').textContent='Not ready';msg(e.message||'Could not verify the offline model. Reload online.',true)})
