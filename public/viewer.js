// Display geometry only. Every model, ruler and edit stays in native video pixels.
const viewer={wide:false,mode:'auto',custom:null,live:null,box:null,pan:null,overlay:true}
const focusCache=new WeakMap(),touches=new Map()
function extent(points){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const p of points){
  if(!p)continue
  const x=p.x??p[0],y=p.y??p[1]
  if(!Number.isFinite(x+y))continue
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 return right-left>3&&bottom-top>3?{x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top}:null
}
function focusRegion(){
 if(stream)return borderLive?viewer.live:null
 if(drawing||picking||scaling||saxMarks)return null
 const lvScan=chamber==='lv'&&track?.count?track:null
 const scan=lvScan||atrialCine()
 if(scan&&!focusCache.has(scan)){
  const points=[]
  if(lvScan){
   for(const f of scan.frames)if(f){
    if(f.path)points.push(...f.path,...(f.hinges||[]))
    else for(const piece of f.pieces)if(piece)points.push(...piece)
   }
  }else for(const s of scan.samples)if(s)points.push(...s.points)
  focusCache.set(scan,extent(points))
 }
 const saved=['ed','es','area'].flatMap(k=>traces[k]?.points||[])
 const roi=scan&&focusCache.get(scan)
 if(roi&&(!active||!saved.length))return roi
 if(roi)saved.push([roi.x-roi.w/2,roi.y-roi.h/2],[roi.x+roi.w/2,roi.y+roi.h/2])
 // Keep the full field during first-time manual tracing.
 const automatic=['ed','es','area'].some(k=>traces[k]?.auto)
 return (roi||automatic)?extent(saved):null
}
function imageLayout(W,H,w,h,roi,custom,wide){
 const base=Math.min(W/w,H/h)
 const margin=wide?24:26,head=wide?0:30
 const target=roi?Math.min((W-2*margin)/(roi.w*1.15),(H-2*margin-head)/(roi.h*1.12)):base
 const scale=Math.max(base,Math.min(8*base,custom?base*custom.zoom:target))
 const x=custom?.x??roi?.x??w/2,y=custom?.y??roi?.y??h/2
 function offset(space,size,wanted){
  return size<=space?(space-size)/2:Math.min(0,Math.max(space-size,wanted))
 }
 const width=w*scale,height=h*scale
 return {W,H,width,height,scale,zoom:scale/base,
  left:offset(W,width,W/2-x*scale),top:offset(H,height,H/2-y*scale+(roi&&!custom?head/2:0))}
}
function endGesture(){
 viewer.pan=null;touches.clear()
}
function resetZoom(){
 viewer.mode='auto';viewer.custom=null;viewer.box=null;endGesture()
}
function setMagnification(zoom,x,y){
 viewer.mode='full'
 if(zoom<=1){viewer.custom=null;return}
 const {W,H}=viewer.box
 // Save the center actually reached after clamping, not the overshoot.
 // Only update it on user input. A temporary letterbox during rotation
 // must not overwrite the selected position in the original orientation.
 const box=imageLayout(W,H,v.videoWidth,v.videoHeight,null,{zoom,x,y},viewer.wide)
 viewer.custom={zoom,x:(W/2-box.left)/box.scale,y:(H/2-box.top)/box.scale}
}
function liveRegion(points){
 const b=points&&extent(points)
 if(!b){
  viewer.live=null
  if(viewer.custom)resetZoom()
  else endGesture()
  return
 }
 const a=viewer.live
 // Hold framing across contraction. Enlarge promptly if the heart moves out.
 if(!a||Math.abs(a.x-b.x)+b.w/2>a.w*.59||Math.abs(a.y-b.y)+b.h/2>a.h*.59)
  viewer.live={...b,w:b.w*1.35,h:b.h*1.25,y:b.y+b.h*.05}
}
function resizedViewport(vp){
 const b=viewer.box
 return b&&(b.W!==vp.clientWidth||b.H!==vp.clientHeight)
}
function cancelViewportDrag(){
 endGesture()
 if(drag){drag=null;$('loupe').hidden=true}
}
function layoutViewer(){
 const el=$('mediaPlane'),vp=$('viewport')
 if(!el.style||!v.videoWidth||!v.videoHeight||(!url&&!stream))return
 const restricted=drawing||picking||scaling||!!saxMarks
 const roi=focusRegion()
 const auto=viewer.mode==='auto'&&roi
 $('screen').classList.toggle('focused',!!auto&&!stream)
 const W=vp.clientWidth,H=vp.clientHeight
 let box=viewer.box
 if(resizedViewport(vp))cancelViewportDrag()
 if(!(W>0&&H>0)){viewer.box=null;return}
 // On a short phone, bring the cue into view once on open or rotation.
 // Keep Stop camera reachable. A change of instructions never scrolls.
 if(stream&&!rec&&!worker&&!viewer.wide&&(!box||box.W!==W||box.H!==H)){
  const extra=$('source').getBoundingClientRect().bottom-window.innerHeight+4
  const room=$('cam').getBoundingClientRect().top-4
  if(extra>0&&room>0)window.scrollBy(0,Math.min(extra,room))
  else if(room<0&&extra<0)window.scrollBy(0,Math.max(extra,room))
 }
 if(!drag||!box||box.W!==W||box.H!==H){
  box=imageLayout(W,H,v.videoWidth,v.videoHeight,auto,restricted?null:viewer.custom,viewer.wide)
  viewer.box=box
  for(const k of ['left','top','width','height']){
   const value=box[k]+'px'
   if(el.style[k]!==value)el.style[k]=value
  }
 }
 const focus=$('focusView')
 focus.hidden=restricted||(!roi&&!viewer.custom&&!(stream&&borderLive&&viewer.mode==='full'))
 focus.textContent=auto||viewer.custom?'Full frame':'Focus '+chamber.toUpperCase()
 $('zoomIn').disabled=restricted||box.zoom>=7.999
 $('zoomOut').disabled=restricted||box.zoom<=1.001
 syncRail()
}
function syncRail(){
 if(!viewer.wide)return
 const camera=!!stream,wall=chamber==='lv'&&track?.count,canHide=!!(wall||atrialCine()||active)
 $('railLive').hidden=!camera||!!rec||!!worker&&!borderLive
 $('railLive').textContent=borderLive?'Raw':'Wall'
 $('railStop').hidden=!camera
 $('viewSeek').hidden=camera
 $('railBorder').hidden=camera||!canHide
 $('railBorder').textContent=viewer.overlay?'Hide':'Show'
 $('railBorder').setAttribute?.('aria-label',viewer.overlay?'Hide overlay':'Show overlay')
 $('railSpeed').hidden=camera||!wall||!track.on
 $('railSpeed').textContent=v.playbackRate+'x'
 $('railPlay').textContent=v.paused?'Play':'Pause'
 $('railBar').max=bar.max
 $('railBar').value=v.currentTime||0
 const cue=camera&&!worker&&!rec?$('source').textContent:''
 const status=camera?(borderLive?$('borderStatus').textContent:cue||'Camera'):
  chamber.toUpperCase()+'   '+v.currentTime.toFixed(2)+' s'+(!viewer.overlay?'   Overlay hidden':wall&&track.on?'   '+$('wallStatus').textContent.split(' · ').slice(0,2).join(' · '):'')
 $('viewInfo').textContent=status+'   /   '+(viewer.box?.zoom||1).toFixed(1)+'x'
}
function cinema(on){
 viewer.wide=on;viewer.overlay=true;endGesture()
 $('screen').classList.toggle('cinema',on)
 $('expandView').setAttribute?.('aria-label',on?'Close full screen':'Full screen')
 $('expandView').setAttribute?.('aria-pressed',String(on))
 $('viewFooter').hidden=!on
 $('viewSeek').hidden=!!stream
 if(c.style)c.style.visibility=''
 if(!on&&viewer.custom)resetZoom()
}
function zoomBy(multiplier){
 const b=viewer.box
 if(!b)return
 const zoom=Math.min(8,Math.max(1,b.zoom*multiplier))
 setMagnification(zoom,(b.W/2-b.left)/b.scale,(b.H/2-b.top)/b.scale)
 render()
}
function initViewer(){
 $('expandView').onclick=()=>{cinema(!viewer.wide);render()}
 $('focusView').onclick=()=>{
  const full=viewer.mode==='auto'||!!viewer.custom
  resetZoom();viewer.mode=full?'full':'auto'
  render()
 }
 $('zoomIn').onclick=()=>zoomBy(1.3)
 $('zoomOut').onclick=()=>zoomBy(1/1.3)
 $('railPlay').onclick=()=>$('play').onclick()
 $('railBar').oninput=()=>seek(+$('railBar').value)
 $('railPrev').onclick=()=>$('prev').onclick()
 $('railNext').onclick=()=>$('next').onclick()
 $('railSpeed').onclick=()=>{$('wallSpeed').onclick();syncRail()}
 $('railBorder').onclick=()=>{
  viewer.overlay=!viewer.overlay
  c.style.visibility=viewer.overlay?'':'hidden'
  syncRail()
 }
 $('railLive').onclick=()=>$('startBorder').onclick()
 $('railStop').onclick=()=>$('cam').onclick()
 const vp=$('viewport')
 // Capture before a canvas edit can consume a move from the old orientation.
 vp.addEventListener?.('pointermove',()=>{
  if(drag&&resizedViewport(vp))cancelViewportDrag()
 },true)
 // Pinch about the fingers' midpoint. Start a new drag after a finger lifts.
 function gesture(){
  const [a,b]=touches.values()
  if(!a)return null
  const r=vp.getBoundingClientRect()
  return {x:(b?(a.x+b.x)/2:a.x)-r.left,y:(b?(a.y+b.y)/2:a.y)-r.top,
   distance:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0,box:viewer.box,left:r.left,top:r.top}
 }
 vp.onpointerdown=e=>{
  if(!viewer.wide||!viewer.box||picking||drawing||scaling||saxMarks||touches.size>=2)return
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  viewer.pan=gesture()
  vp.setPointerCapture?.(e.pointerId)
 }
 vp.onpointermove=e=>{
  const p=viewer.pan
  if(!p||!touches.has(e.pointerId))return
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  const next=gesture(),b=p.box
  // A move can arrive before ResizeObserver runs. Its coordinates no
  // longer belong to the gesture that began in the previous viewport.
  if(b.W!==vp.clientWidth||b.H!==vp.clientHeight||next.left!==p.left||next.top!==p.top){
   endGesture();layoutViewer();return
  }
  if(!p.distance&&b.zoom<=1)return
  const zoom=Math.max(1,Math.min(8,b.zoom*(p.distance?next.distance/p.distance:1)))
  const scale=b.scale*zoom/b.zoom
  setMagnification(zoom,(p.x-b.left)/b.scale+(b.W/2-next.x)/scale,
   (p.y-b.top)/b.scale+(b.H/2-next.y)/scale)
  if(p.distance)render()
  else layoutViewer()
 }
 vp.onpointerup=vp.onpointercancel=vp.onlostpointercapture=e=>{
  if(touches.delete(e.pointerId))viewer.pan=gesture()
 }
 window.addEventListener?.('keydown',e=>{if(e.key==='Escape'&&viewer.wide){cinema(false);render()}})
 const refresh=()=>{if(url||stream)render()}
 if(typeof ResizeObserver==='function')new ResizeObserver(refresh).observe(vp)
 else window.addEventListener?.('resize',refresh)
 v.addEventListener('resize',()=>{
  if(!v.videoWidth||!v.videoHeight)return
  if(c.width!==v.videoWidth||c.height!==v.videoHeight){
   c.width=v.videoWidth;c.height=v.videoHeight;resetZoom();viewer.live=null;refresh()
  }
 })
}
