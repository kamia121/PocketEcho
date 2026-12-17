// All traces and scale marks belong to a single source clip. Values are in native video coordinates.
let rvSaving=false
let chamber='lv',study={},scaleMarks=[],scaling=false,pxPerCm=0,drag=null,lvPair=null,rvNotice='',rvReady=false
const modes=['lv','rv','la','ra']
const isAtrium=()=>chamber==='la'||chamber==='ra'
function clearStudy(){
 study={lv:{},rv:{},la:{},ra:{}}
 chamber='lv';traces=study.lv;lv=true;active='';lvPair=null
 scaleMarks=[];scaling=false;pxPerCm=0;drag=null;rvNotice=''
 $('rvStatus').textContent='';$('rvProgress').hidden=true
 $('view').selectedIndex=0;$('mirror').checked=false;$('spanCm').value='5';$('rvBox').value='0.8'
 $('loupe').hidden=true;$('manualLV').open=false
}
function choose(key){
 if(busy||!url)return
 v.pause();active='';drag=null;scaling=false;chamber=key;lv=key==='lv';traces=study[key]
 $('loupe').hidden=true;drawing=false;anchor=null;$('crop').textContent='Crop sector'
 if(picking)clearQuad()
 if(!lv&&track?.on)$('walls').onclick()
 if(!lv){replay(false);$('light').textContent=''}
 render()
}
function scaleValue(){
 const d=Number($('spanCm').value)
 if(scaleMarks.length!==2||!(d>0&&d<=100))return 0
 const [a,b]=scaleMarks,n=Math.hypot(a.x-b.x,a.y-b.y)
 return n>=12?n/d:0
}
function areaText(area,scale){
 if(!area)return ''
 return scale?(area/(scale*scale)).toFixed(1)+' cm²':Math.round(area).toLocaleString()+' px²'
}
function valueFor(name){
 const record=study[name]
 if(name==='la'||name==='ra')return areaText(measure(record.area?.points||[],false),pxPerCm)
 const [d,s]=['ed','es'].map(k=>measure(record[k]?.points||[],name==='lv'))
 if(d&&s&&record.es.time-record.ed.time>.015&&s<d)return ((1-s/d)*100).toFixed(1)+'%'
 return ''
}
function setPhase(key){
 if(!url||busy||v.seeking)return
 v.pause();scaling=false;drag=null;drawing=false;anchor=null
 if(picking)clearQuad()
 $('crop').textContent='Crop sector'
 if(track?.on)$('walls').onclick()
 active=key
 if(traces[key])v.currentTime=traces[key].time
 else traces[key]={time:v.currentTime,points:[],undo:[]}
 render()
}
function recordEdit(t){
 t.undo??=[];t.undo.push(t.points.map(p=>({...p})))
 if(t.undo.length>40)t.undo.shift()
}
function handlePoint(e){
 const f=fit(),r=c.getBoundingClientRect()
 return {x:(e.clientX-r.left-f.x)/f.scale,y:(e.clientY-r.top-f.y)/f.scale}
}
function inside(p){return p.x>=0&&p.x<=c.width&&p.y>=0&&p.y<=c.height}
function magnify(p){
 const lens=$('loupe'),g=lens.getContext('2d')
 lens.hidden=false;lens.style.left=p.x<c.width/2?'auto':'8px';lens.style.right=p.x<c.width/2?'8px':'auto'
 const d=48/fit().scale
 g.fillStyle='#000';g.fillRect(0,0,192,192)
 g.drawImage(v,p.x-d/2,p.y-d/2,d,d,0,0,192,192)
 g.strokeStyle='#74ffe0';g.lineWidth=3;g.beginPath();g.moveTo(72,96);g.lineTo(120,96);g.moveTo(96,72);g.lineTo(96,120);g.stroke()
}
function startTouch(e){
 if(busy||v.seeking||!v.paused||!e.isPrimary||!url)return
 const p=handlePoint(e);if(!inside(p))return
 if(picking)return addCorner(p.x,p.y)
 if(drawing)return mark(p.x,p.y)
 if(scaling){
  if(scaleMarks.length===2)scaleMarks=[]
  scaleMarks.push(p);drag={point:p,id:e.pointerId,ruler:true}
 }else{
  const t=traces[active]
  if(!t||Math.abs(t.time-v.currentTime)>.005)return
  const nearest=t.points.map((q,i)=>({i,d:Math.hypot(p.x-q.x,p.y-q.y)*fit().scale})).sort((a,b)=>a.d-b.d)[0]
  recordEdit(t)
  let index
  if(nearest&&nearest.d< (t.auto?12:8))index=nearest.i
  else if(t.auto){
   let best=Infinity
   t.points.forEach((a,i)=>{
    const b=t.points[(i+1)%t.points.length],u=b.x-a.x,w=b.y-a.y
    const f=Math.min(1,Math.max(0,((p.x-a.x)*u+(p.y-a.y)*w)/(u*u+w*w||1)))
    const d=Math.hypot(p.x-a.x-f*u,p.y-a.y-f*w)
    if(d<best){best=d;index=i+1}
   })
   t.points.splice(index,0,p)
  }else{index=t.points.length;t.points.push(p)}
  drag={point:t.points[index],id:e.pointerId}
 }
 c.setPointerCapture?.(e.pointerId)
 magnify(drag.point);render()
}
function paintTrace(){
 const t=traces[active],points=scaling?scaleMarks:t?.points
 if(!points?.length||!v.paused||v.seeking||(!scaling&&Math.abs(t.time-v.currentTime)>.005))return
 const factor=1/fit().scale
 ctx.save();ctx.strokeStyle=scaling?'#ffdf89':active==='es'?'#ffbc70':'#51ffda'
 ctx.lineWidth=2*factor;ctx.lineJoin='round';ctx.beginPath()
 points.forEach(p=>ctx.lineTo(p.x,p.y))
 if(!scaling&&points.length>=3){ctx.closePath();ctx.fillStyle='rgba(80,230,215,.1)';ctx.fill()}
 ctx.stroke()
 for(const p of points){
  ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(p.x,p.y,(drag?.point===p?5:3.3)*factor,0,Math.PI*2);ctx.fill()
 }
 ctx.restore()
}
function renderStudy(){
 const atrial=isAtrium(),rv=chamber==='rv',t=traces[active],sub=view.selectedIndex===2
 pxPerCm=scaleValue()
 for(const name of modes){
  $(name).classList.toggle('on',name===chamber);$(name).disabled=busy
  $(name+'Value').className=name==='lv'&&lvPair&&!valueFor('lv')?lvPair.grade:''
  $(name+'Value').textContent=valueFor(name)||(name==='lv'&&lvPair?'AI '+lvPair.median.toFixed(1)+'%':({lv:'EF',rv:'FAC',la:'Area',ra:'Area'})[name])
 }
 $('manualLV').hidden=!lv
 $('rvPane').hidden=!rv
 $('rvAI').hidden=sub
 $('subNote').hidden=!sub
 $('rulerBox').hidden=lv
 $('atrial').hidden=!atrial
 $('phases').hidden=atrial
 $('traceTools').hidden=lv&&!$('manualLV').open
 $('aiTools').hidden=!lv
 $('efContent').hidden=!lv
 $('useTiming').hidden=!lvPair||lv||rv
 $('useTiming').disabled=!!traces.area
 $('useTiming').textContent='Go to LV ES'+(lvPair?.flag?' (flagged)':'')
 $('rvSuggest').hidden=!rv||sub||!t||!!t.points.length||!rvReady
 $('rvRun').disabled=busy||rvSaving||sub||!!traces.ed?.points.length||!!traces.es?.points.length
 $('rvRun').textContent=rvReady?'Analyze RV FAC':'Download & analyze RV'
 $('rvSize').textContent=rvReady?'RV model saved on device':'First use downloads 79 MB over the internet.'
 $('rvClear').hidden=!traces.ed&&!traces.es
 $('rvClear').disabled=busy
 $('view').disabled=busy||!!study.rv.ed||!!study.rv.es
 $('rvStatus').textContent=rvNotice
 $('scaleStart').textContent=scaling?'Finish scale':pxPerCm?'Replace scale':'Set scale'
 $('scaleClear').hidden=!scaleMarks.length
 $('scaleHelp').textContent=scaling?(scaleMarks.length<2?'Tap two ruler marks on the video. Enter their separation in cm.':'')+(pxPerCm?'Scale: '+pxPerCm.toFixed(1)+' pixels/cm. Tap Finish scale.':scaleMarks.length===2?'Use marks further apart and a positive distance. Tap again to restart.':''):pxPerCm?pxPerCm.toFixed(1)+' pixels/cm for this clip.':'Set a known distance for cm². Otherwise areas stay in pixels.'
 $('scaleInput').hidden=!scaling
 $('rulerBox').open=scaling||$('rulerBox').open
 for(const k of ['ed','es','area']){
  const o=$(k),a=traces[k],txt=k==='area'?chamber.toUpperCase():k.toUpperCase()
  o.classList.toggle('on',active===k)
  o.textContent=a?txt+' '+a.time.toFixed(2)+' s':k==='area'?'Trace '+txt+' here':'Set '+txt
  o.disabled=busy||!!stream||!v.videoWidth||v.seeking||scaling
 }
 $('editRow').hidden=!t||scaling
 $('undo').disabled=!t?.undo?.length
 $('hint').hidden=!scaling&&!active
 $('hint').textContent=scaling?'Scale · '+scaleMarks.length+'/2 marks':active?chamber.toUpperCase()+' · '+(atrial?'Area':active.toUpperCase())+' · '+t.points.length+' points':''
 $('help').textContent=scaling?'Use a straight-on image at fixed zoom. Calibration assumes equal horizontal and vertical scale.':
  t?(t.auto?'Review the suggested outline. Drag a point to adjust or tap a missing edge.':'Tap at least 6 points from hinge to hinge around the inner border. Drag to adjust.'):
  atrial?'Pause at maximum '+chamber.toUpperCase()+' size before '+(chamber==='la'?'mitral':'tricuspid')+' opening. Exclude '+(chamber==='la'?'pulmonary veins and appendage.':'caval veins and appendage.'):
  'Set ED first, then scrub to ES in the same beat. Trace from one '+(lv?'mitral':'tricuspid')+' hinge around the apex to the other.'
 const value=valueFor(chamber),label=atrial?chamber.toUpperCase()+' area':lv?'Manual LV EF':sub?'RV area change':traces.ed?.auto||traces.es?.auto?'Draft RV FAC':'RV FAC'
 $('result').textContent=value?label+' '+value:''
 const ed=measure(traces.ed?.points||[],lv),es=measure(traces.es?.points||[],lv)
 $('detail').textContent=t&&t.points.length>=6&&!measure(t.points,lv)?'Invalid outline. Check for crossing or duplicate points.':
  atrial?value?(pxPerCm?'Calibrated 2D area.':'Uncalibrated area. Set the scale for cm².'):'The last point closes to the first across the valve plane.':
  ed&&es&&!value?'Check phase order and borders. ES must follow ED and be smaller.':
  rv&& (ed||es)?'ED '+(areaText(ed,pxPerCm)||'...')+' · ES '+(areaText(es,pxPerCm)||'...'):
  lv?'Single-plane Simpson method · 20 discs':'FAC uses the difference in areas divided by ED area.'
}
function initStudy(){
 clearStudy()
 for(const k of modes)$(k).onclick=()=>choose(k)
 for(const k of ['ed','es','area'])$(k).onclick=()=>setPhase(k)
 $('manualLV').ontoggle=()=>{if(!$('manualLV').open&&lv)active='';render()}
 $('useTiming').onclick=()=>{if(lvPair)seek(lvPair.es/50)}
 $('scaleStart').onclick=()=>{
  v.pause();active='';scaling=!scaling
  if(scaling)scaleMarks=[]
  render()
 }
 $('scaleClear').onclick=()=>{scaleMarks=[];scaling=false;render()}
 $('spanCm').oninput=render
 $('view').onchange=render
 $('rvRun').onclick=()=>analyzeRV()
 $('rvSuggest').onclick=()=>analyzeRV(active)
 $('saveRV').onclick=saveRV
 $('rvClear').onclick=()=>{study.rv=traces={};active='';rvNotice='';render()}
 c.onpointerdown=startTouch
 c.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const p=handlePoint(e)
  if(inside(p)){Object.assign(drag.point,p);magnify(p);render()}
 }
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{drag=null;$('loupe').hidden=true;render()}
 $('undo').onclick=()=>{const t=traces[active];if(t?.undo?.length)t.points=t.undo.pop();if(t&&!t.points.length)t.auto=false;render()}
 $('reset').onclick=()=>{delete traces[active];active='';render()}
}

const rvCacheName='rv-fac-v1:'+location.pathname.replace(/index\.html$/,'')
function rvKey(e){return new URL(e.name+'?hash='+e.sum,location.href).href}
async function rvManifest(){
 if(!localCache)throw Error('Finish offline setup first.')
 const res=await localCache.match(new URL('rv.json',location.href).href)
 const entries=res&&await res.json()
 if(entries?.length!==8)throw Error('RV model unavailable in this build.')
 return entries
}
async function checkRV(){
 try{
  const entries=await rvManifest(),cache=await caches.open(rvCacheName)
  for(const e of entries)if(!await cache.match(rvKey(e)))return
  rvReady=true;$('rvMeter').textContent='Saved on device';$('saveRV').textContent='Verify RV';render()
 }catch{}
}
async function rvBytes(check,progress){
 const entries=await rvManifest(),cache=await caches.open(rvCacheName)
 const out=new Uint8Array(entries.reduce((a,b)=>a+b.size,0))
 let offset=0
 for(const e of entries){
  check()
  let ok=false
  for(let attempt=0;attempt<2;attempt++){
   const hit=await cache.match(rvKey(e))
   const res=hit||await fetch(rvKey(e),{cache:'no-store',signal:AbortSignal.timeout(90000)})
   if(!res.ok)throw Error('RV download interrupted. Reconnect and retry.')
   const data=await res.arrayBuffer()
   check()
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
   if(data.byteLength!==e.size||digest!==e.sum){await cache.delete(rvKey(e));rvReady=false;continue}
   if(!hit)await cache.put(rvKey(e),new Response(data))
   out.set(new Uint8Array(data),offset);offset+=data.byteLength
   progress(offset/out.length);ok=true;break
  }
  if(!ok)throw Error('RV file check failed. Retry online.')
 }
 rvReady=true;$('rvMeter').textContent='Saved on device';$('saveRV').textContent='Verify RV'
 return out
}
function pickRV(masks,fps){
 // Look for a local maximum followed by the next minimum within one contraction.
 const valid=m=>m&&!m.cut&&!m.split&&m.x<60&&m.y<85
 const smooth=masks.map((m,i)=>valid(m)?(2*m.size+(valid(masks[i-1])?masks[i-1].size:m.size)+(valid(masks[i+1])?masks[i+1].size:m.size))/4:null)
 const candidates=[]
 for(let i=1;i<masks.length-2;i++){
  if(!smooth[i]||!smooth[i-1]||!smooth[i+1]||smooth[i]<smooth[i-1]||smooth[i]<=smooth[i+1])continue
  for(let j=i+1;j<masks.length-1&&j-i<=fps*.65;j++){
   const a=masks[j-1],b=masks[j]
   if(!smooth[j]||!smooth[j+1]||Math.hypot(a.x-b.x,a.y-b.y)>12)break
   if(smooth[j]>smooth[j-1]||smooth[j]>=smooth[j+1])continue
   if(j-i>=fps*.14&&b.size<masks[i].size&&Math.hypot(masks[i].x-b.x,masks[i].y-b.y)<18){
    candidates.push({i,j,fac:100*(1-b.size/masks[i].size)})
   }
   break
  }
 }
 if(!candidates.length)throw Error('No clear contraction. Check orientation and framing, or trace ED and ES manually.')
 const ordered=candidates.map(o=>o.fac).sort((a,b)=>a-b)
 const mid=(ordered[(ordered.length-1)>>1]+ordered[ordered.length>>1])/2
 const choice=candidates.sort((a,b)=>Math.abs(a.fac-mid)-Math.abs(b.fac-mid)||Math.abs(a.i-masks.length/2)-Math.abs(b.i-masks.length/2))[0]
 return {...choice,count:candidates.length,wide:ordered.at(-1)-ordered[0]>10}
}
function rvCrop(){
 const side=Math.min(v.videoWidth,v.videoHeight)*(Number($('rvBox').value)||.8)
 return {x:(v.videoWidth-side)/2,y:(v.videoHeight-side)/2,side}
}
function rvPreview(){
 if(chamber!=='rv'||view.selectedIndex===2||active||scaling||!v.videoWidth)return
 const {x,y,side}=rvCrop()
 ctx.save();ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.rect(0,0,c.width,c.height);ctx.rect(x,y,side,side);ctx.fill('evenodd')
 ctx.strokeStyle='#a3e9ff';ctx.lineWidth=1.4/fit().scale;ctx.strokeRect(x,y,side,side);ctx.restore()
}
async function saveRV(){
 if(rvSaving||busy||worker||terminateJob)return
 rvSaving=true;render()
 const meter=$('rvMeter'),bar=$('rvBar')
 bar.hidden=false;bar.value=0;meter.textContent='Checking files...'
 try{
  const model=await rvBytes(()=>{},f=>{bar.value=Math.round(100*f);meter.textContent=bar.value+'% · 79 MB'})
  meter.textContent='Verifying model...'
  await job(null,null,model)
  meter.textContent='Verified · 79 MB on device'
 }catch(e){meter.textContent=e.message}
 finally{rvSaving=false;bar.hidden=true;render()}
}
async function analyzeRV(single){
 if(rvSaving||busy||terminateJob||!url||chamber!=='rv'||view.selectedIndex===2)return
 const id=runId,check=()=>{if(id!==runId)throw Error('Stopped')}
 const progress=(value,title)=>{
  check();$('rvProgress').hidden=false;$('rvProgress').value=Math.round(value)
  rvNotice=Math.floor(value)+'% · '+title;$('rvStatus').textContent=rvNotice
 }
 const fps=12,T=single?1:Math.floor(Math.min(v.duration,2)*fps),flipped=$('mirror').checked
 v.pause();active=single||'';scaling=false;lock(true)
 try{
  if(!single&&(!Number.isFinite(T)||T<12))throw Error('Use a clip of at least one second.')
  checkpoint('preparing RV');progress(0,'Preparing RV model')
  const model=await rvBytes(check,f=>progress(28*f,'Checking RV files'))
  check()
  const temp=document.createElement('canvas');temp.width=temp.height=112
  const g=temp.getContext('2d',{willReadFrequently:true}),box=rvCrop(),data=new Uint8Array(T*12544)
  if(flipped){g.translate(112,0);g.scale(-1,1)}
  let hot=0,motion=0
  checkpoint('reading RV frames')
  for(let i=0;i<T;i++){
   if(!single)await moveTo(i/fps)
   check()
   g.drawImage(v,box.x,box.y,box.side,box.side,0,0,112,112)
   const rgba=g.getImageData(0,0,112,112).data,px=gray(rgba)
   if(hotspots(rgba).length)hot++
   for(let j=0;j<12544;j++){
    const x=j%112,y=Math.floor(j/112)
    if(x+y<=67||x-y>=67)px[j]=0
    if(i&&Math.abs(px[j]-data[j])>12)motion++
   }
   data.set(px,i*12544)
   progress(28+12*(i+1)/T,'Reading frames')
  }
  if(!single&&motion<T*40)throw Error('Too little motion. Check for a frozen loop.')
  checkpoint('tracing RV');progress(40,'Starting RV model')
  const {masks}=await job(data,(_,f,k,n)=>progress(40+58*f,'Tracing RV '+k+' / '+n),model)
  check()
  const mapMask=m=>m.points.map(({x,y})=>({x:box.x+(flipped?112-x:x)*box.side/112,y:box.y+y*box.side/112}))
  if(single){
   const m=masks[0]
   if(!m||m.cut||m.split||m.x>=60||m.y>=85||!measure(mapMask(m),false))throw Error('No usable RV border. Tap to trace manually.')
   const t=traces[single]
   recordEdit(t);t.points=mapMask(m);t.auto=true
   rvNotice='Draft '+single.toUpperCase()+' border. Inspect and adjust before use.'
   return
  }
  const pair=pickRV(masks,fps)
  const next={}
  for(const [key,index] of [['ed',pair.i],['es',pair.j]]){
   const points=mapMask(masks[index])
   if(!measure(points,false))throw Error('Unusable RV boundary. Trace the two phases manually.')
   next[key]={time:index/fps,points,auto:true,undo:[]}
  }
  await moveTo(next.ed.time);check()
  study.rv=traces=next;active='ed'
  rvNotice=(hot>=3?'Possible glare. ':'')+(pair.wide?'Wide variation. ':'')+'Draft from '+pair.count+' candidate '+(pair.count===1?'pair':'pairs')+'. Check ED and ES. Clear a phase to redraw it.'
 }catch(e){if(id===runId)rvNotice=e.message}
 finally{if(id===runId){checkpoint('');$('rvProgress').hidden=true;lock(false);render()}}
}
