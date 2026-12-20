// This state belongs to one in-memory recording. The playback worker never
// sends a recorded EF job and cannot change the selected measurement.
function selectedSummary(intervals){
 const chosen=intervals.filter(r=>r.use),values=chosen.flatMap(r=>r.values).sort((a,b)=>a-b)
 const n=values.length
 return {median:n?(values[n>>1]+values[(n-1)>>1])/2:null,n,windows:chosen.length,
  warn:chosen.some(r=>r.warn)}
}
function overlaps(a,b){return a.start<b.end-.00001&&b.start<a.end-.00001}
function startPlaybackTrace(scan,source,zone,notify){
 const decoder=document.createElement('video')
 decoder.muted=true;decoder.playsInline=true;decoder.preload='auto'
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true})
 const w=new Worker('./worker.js'),paths=new Map(),cache=new Map()
 const dt=.08,n=Math.ceil(v.duration/dt),state={paths,dt,close}
 let done=false,cancel=null,timer=0,built=0,valid=0,seq=0,position=0
 function close(){
  if(done)return
  done=true;clearTimeout(timer);cancel?.();cancel=null;w.terminate()
  decoder.pause();decoder.removeAttribute('src');decoder.load();cache.clear()
 }
 function wait(target,event,action,ms){
  return new Promise((resolve,reject)=>{
   const finish=(value,error)=>{
    clearTimeout(timer);target.removeEventListener(event,ok);target.removeEventListener('error',fail)
    cancel=null
    if(error)reject(Error(error));else resolve(value)
   }
   const ok=e=>finish(e),fail=()=>finish(null,'Preview failed')
   target.addEventListener(event,ok);target.addEventListener('error',fail)
   cancel=fail;timer=setTimeout(fail,ms)
   try{action()}catch{fail()}
  })
 }
 async function sample(i){
  i=Math.min(n-1,Math.max(0,i))
  if(cache.has(i))return cache.get(i)
  if(done)throw Error('Stopped')
  const time=i*dt
  if(Math.abs(decoder.currentTime-time)>.001)await wait(decoder,'seeked',()=>{decoder.currentTime=time},7000)
  if(done||decoder.videoWidth!==v.videoWidth||decoder.videoHeight!==v.videoHeight)throw Error('Changed source')
  const rgba=frame(g,zone,decoder),a=gray(rgba)
  cache.set(i,{a,hot:hotspots(rgba).length>0})
  if(cache.size>36)cache.delete(cache.keys().next().value)
  return cache.get(i)
 }
 function needed(i){return i>=0&&i<n&&(i*dt<scan.start||i*dt>=scan.end)&&!paths.has(i)}
 async function run(){
  try{
   notify('Preparing wall preview…')
   const boot=await wait(w,'message',()=>{sendAssets(w,null,'frametracer').catch(()=>cancel?.())},45000)
   if(boot.data.type!=='ready'||done)throw Error('Model unavailable')
   await wait(decoder,'loadeddata',()=>{decoder.src=source;decoder.load()},15000)
   if(done)return
   // Fill at most 120 s at a time. On longer recordings the preview follows
   // the playhead and evicts older chunks. The measurement window is untouched.
   while(!done){
    const here=Math.max(0,Math.round(v.currentTime/dt))
    if(needed(here)&&Math.abs(here-position)>25)position=here
    const end=n>1500?Math.min(here+240,n):n
    if(position>=end&&n>1500)position=Math.max(0,here-24)
    while(position<end&&!needed(position))position++
    if(position>=end){
     notify(valid?'Wall preview ready · Outside interval excluded from EF':'No supported border outside interval')
     if(n<=1500){close();return}
     await new Promise(resolve=>{cancel=resolve;timer=setTimeout(resolve,350)})
     position=Math.max(0,here-24);continue
    }
    const i=position++,input=new Uint8Array(13*12544)
    const mid=await sample(i)
    let result=null
    if(!mid.hot){
     for(let j=-6;j<=6;j++)input.set((await sample(i+j)).a,(j+6)*12544)
     if(done)return
     const {data:d}=await wait(w,'message',()=>w.postMessage({type:'border',data:input,seq:++seq},[input.buffer]),10000)
     if(d.type!=='border'||d.seq!==seq)throw Error('Worker failed')
     const p=previewContour(d.points,d.depth,mid.a,zone,v.videoWidth,v.videoHeight,null)
     if(p)result={path:p.path,ends:p.ends,partial:p.partial}
    }
    if(done)return
    paths.set(i,result);built++
    if(result)valid++
    if(paths.size>1500)paths.delete(paths.keys().next().value)
    if(built%5===1)notify('Tracing outside EF interval · '+built+' frames checked')
    if(v.paused&&Math.abs(v.currentTime-i*dt)<=dt/2&&track===scan)render()
   }
  }catch{
   if(!done){close();notify('Preview interrupted. Turn it off and on to retry.')}
  }
 }
 run()
 return state
}
function initClipReview(){
 let list=[],current=null,session=null
 const strip=$('activeBeat')
 function position(){
  const show=!!session&&!!track&&!track.sax&&lv&&!!url&&$('windowPicker').open&&!active&&!scaling&&!drawing&&!picking&&(!viewer.wide||viewer.overlay)
  if(viewer.wide&&strip.parentNode!==$('viewFooter'))$('viewFooter').prepend(strip)
  if(!viewer.wide&&strip.parentNode!==$('lab'))$('transport').after(strip)
  strip.hidden=!show;strip.inert=busy
  if(!show)return
  const {r,included}=session,b=r.beats[track.review]
  const outside=v.currentTime<track.start-.001||v.currentTime>=track.end
  const blocked=!canUse(r,b)
  $('pickBeat').disabled=blocked||outside
  $('pickBeat').textContent=blocked?'Flagged':included.has(b)?'Exclude':'Include'
  $('pickBeat').classList.toggle('keep',!included.has(b)&&!blocked)
  $('prevBeat').disabled=$('nextBeat').disabled=r.beats.length<2
  $('replayBeat').textContent='▶ Beat '+(track.review+1)+' / '+r.beats.length
  const pct=Number.isFinite(b.ef)?b.ef.toFixed(1)+'%':'—'
  $('beatState').textContent=outside?'Outside EF interval · Preview only':'Beat EF '+pct+' · '+(included.has(b)?'Included':'Excluded')+(b.flag||r.grade==='red'?' · Check trace':'')
 }
 const canUse=(r,b)=>Number.isFinite(b?.ef)&&b.ef>0&&b.ef<100&&!PocketEdges.note(b)&&!!PocketDepth.efText(r)
 async function showBeat(i,play=true){
  if(busy||!session||!track||!lv||!$('beats').onchange)return
  const scan=track,{r}=session
  const beat=r.beats[i]
  if(!beat)return
  const target=url
  scan.previewBeat=null
  $('beats').value=String(i)
  await $('beats').onchange()
  if(track!==scan||url!==target||!session||busy||!lv)return
  if(beat.drawable&&beat.ed<beat.es){
   active='';scan.on=true;scan.previewBeat=beat
   wallControls();render()
   if(!viewer.wide)$('screen').scrollIntoView?.({block:'start'})
   if(play){try{await v.play()}catch{$('windowNote').textContent='Tap Play to review this beat.'}}
  }
  position()
 }
 $('prevBeat').onclick=()=>showBeat((track.review+track.total-1)%track.total)
 $('nextBeat').onclick=()=>showBeat((track.review+1)%track.total)
 $('replayBeat').onclick=()=>showBeat(track.review)
 $('pickBeat').onclick=()=>{if(!busy){$('includePair').onclick?.();position()}}
 $('windowPicker').ontoggle=()=>{
  if(track&&!$('windowPicker').open)track.previewBeat=null
  position()
  if($('windowPicker').open&&session&&track&&!viewer.wide&&!busy)$('screen').scrollIntoView?.({block:'start'})
 }

 const rows=$('windowRows')
 function refresh(){
  rows.replaceChildren()
  for(const r of list){
   const row=document.createElement('div'),label=document.createElement('label')
   const use=document.createElement('input'),remove=document.createElement('button')
   use.type='checkbox';use.checked=r.use
   use.onchange=()=>{r.use=use.checked;refresh()}
   const summary=selectedSummary([{...r,use:true}])
   label.append(use,document.createTextNode(r.start.toFixed(2)+'–'+r.end.toFixed(2)+' s · '+summary.n+' beats · '+summary.median.toFixed(1)+'%'+(r.warn?' · Check':'')))
   remove.textContent='Remove';remove.onclick=()=>{list=list.filter(x=>x!==r);refresh()}
   const review=document.createElement('button')
   review.textContent='Review'
   review.onclick=async()=>{
    if(busy||!url||!lv||$('clipRange').inert)return
    const clip=url
    if(!current||current.start!==r.start||current.end!==r.end){
     applyRange({start:r.start,length:r.end-r.start,loop:false},'start')
     await $('analyze').onclick()
    }
    if(url!==clip||!track||!session||busy)return
    const {r:analysis,included}=session
    const matches=analysis.beats.filter(b=>canUse(analysis,b)&&r.times.includes(b.ed+'/'+b.es))
    if(matches.length===r.times.length){
     included.clear()
     for(const b of matches)included.add(b)
     track.included=analysis.beats.map(b=>included.has(b)&&!b.flag)
    }
    const matched=matches.length===r.times.length
    await showBeat(matched?analysis.beats.indexOf(matches[0]):track.review)
    if(!matched)$('windowNote').textContent='Detected beat times changed. Review the new beats before updating this saved interval.'
   }
   row.append(label,review,remove);rows.append(row)
  }
  const s=selectedSummary(list)
  $('selectedEF').textContent=s.n?'Selected Simpson EF '+s.median.toFixed(1)+'% · '+s.n+(s.n===1?' beat in ':' beats in ')+s.windows+(s.windows===1?' interval':' intervals')+(s.warn?' · Unreliable':''):'No saved intervals selected'
  $('selectedEF').className=s.warn?'red':''
  $('saveWindow').disabled=!current||!current.values.length
  $('saveWindow').textContent=current&&list.some(r=>r.start===current.start&&r.end===current.end)?'Update interval':'Keep interval'
  $('currentWindow').hidden=!current
  $('windowPicker').hidden=(!current&&!list.length)||!lv||!url
 }
 function clearCurrent(){
  session=null;strip.hidden=true;current=null;$('beatRowsPicker').replaceChildren();$('windowNote').textContent='';refresh()
 }
 function update(r,start,length,included){
  const values=[...included].map(b=>b.ef).filter(x=>Number.isFinite(x)&&x>0&&x<100)
  session={r,included}
  current={start,end:start+length,values,times:[...included].map(b=>b.ed+'/'+b.es),warn:r.grade==='red'||[...included].some(b=>b.flag),use:true}
  $('beatRowsPicker').replaceChildren()
  for(const [i,b] of r.beats.entries()){
   const row=document.createElement('div'),jump=document.createElement('button')
   const label=document.createElement('label'),use=document.createElement('input')
   jump.textContent='Beat '+(i+1)+' · '+(start+b.ed/50).toFixed(2)+' s'
   jump.onclick=()=>showBeat(i)
   jump.setAttribute('aria-pressed',String(track.review===i))
   use.type='checkbox';use.checked=included.has(b)
   use.disabled=!canUse(r,b)
   use.onchange=async()=>{
    const selectedScan=track,checked=use.checked
    if(!busy&&$('beats').onchange){
     await showBeat(i)
     if(track===selectedScan&&checked!==included.has(b))$('includePair').onclick?.()
    }
   }
   label.append(use,document.createTextNode((Number.isFinite(b.ef)?b.ef.toFixed(1)+'%':'—')+(b.flag?' · Check':'')))
   row.append(jump,label);$('beatRowsPicker').append(row)
  }
  const n=selectedSummary([current])
  $('workingEF').textContent=n.n?'This interval · '+n.median.toFixed(1)+'% · '+n.n+' selected':'No beats selected'
  $('windowNote').textContent='';refresh()
 }
 $('saveWindow').onclick=()=>{
  if(!current?.values.length||busy)return
  const match=list.find(r=>r.start===current.start&&r.end===current.end)
  if(list.some(r=>r!==match&&overlaps(r,current))){
   $('windowNote').textContent='This overlaps another saved interval. Remove that interval or choose a separate time.';return
  }
  if(match)Object.assign(match,current,{use:match.use})
  else list.push({...current})
  refresh()
  $('windowNote').textContent='Saved in this tab. Change the range and trace again to add another interval.'
 }
 $('fullTrace').onclick=()=>{
  if(!track||track.sax||!lv||busy)return
  if(track.extra){
   track.extra.close();track.extra=null;$('extraInfo').textContent='';wallControls();render();return
  }
  if(quad||$('stabilize').checked){$('extraInfo').textContent='Turn off perspective and stabilization and trace again to preview the full clip.';return}
  const scan=track
  if(loopingRange())$('rangeLoop').click()
  scan.loop=false;scan.on=true;scan.previewBeat=null

  scan.extra=startPlaybackTrace(scan,url,scan.previewBox,t=>{if(track===scan)$('extraInfo').textContent=t})
  wallControls();render();follow()
 }
 return {position,clearCurrent,reset(){list=[];clearCurrent()},update}
}

if(typeof window!=='undefined')window.clipReview=initClipReview()
