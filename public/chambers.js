// All traces and scale marks belong to a single source clip. Values are in native video coordinates.
let acceptedRuler=null,autoScale=true,plane='a4c',studies={},plaxReady=false,rvSaving=false
const emptyStudy=()=>({lv:{},rv:{},la:{},ra:{},notice:'',box:'1',guided:true})
const volumeMode=()=>chamber==='lv'&&plane!=='psax'
function changeView(){
 if(busy||!url)return
 stopFollow();v.playbackRate=1
 plane=$('plane').value
 study=studies[plane]??=emptyStudy()
 track=study.cine||null
 if(track)wallControls()
 else renderMap()
 $('boxSize').value=study.box
 choose('lv')
}
let chamber='lv',study={},scaleMarks=[],scaling=false,pxPerCm=0,drag=null,lvPair=null,rvNotice='',rvReady=false
const modes=['lv','rv','la','ra']
const isAtrium=()=>chamber==='la'||chamber==='ra'
function clearStudy(){
 saxMarks=null;saxNote='';$('saxLevel').value='';$('saxBar').hidden=true
 acceptedRuler=null;autoScale=true;$('autoScale').checked=true;$('autoFrame').checked=true;$('longScan').checked=false
 plane=$('plane').value='a4c';study=emptyStudy();studies={a4c:study}
 $('flipAtria').checked=false;$('boxSize').value='1';$('autoProgress').hidden=true
 chamber='lv';traces=study.lv;lv=true;active='';lvPair=null
 scaleMarks=[];scaling=false;pxPerCm=0;drag=null;rvNotice=''
 $('rvStatus').textContent='';$('rvProgress').hidden=true
 $('view').selectedIndex=0;$('mirror').checked=false;$('spanCm').value='5';$('rvBox').value='auto'
 $('loupe').hidden=true;addNext=false
}
let addNext=false
function choose(key){
 if(busy||!url)return
 resetZoom()
 // Keep the same media element playing. A switch does not emit another play event.
 stopFollow();saxMarks=null;active='';drag=null;scaling=false;addNext=false
 chamber=key;lv=key==='lv'&&plane==='a4c';traces=study[key]
 $('loupe').hidden=true;drawing=false;anchor=null;$('crop').textContent='Crop sector'
 if(picking)clearQuad()
 if(key!=='lv'&&track?.on){
  track.suspended=true;track.on=false;v.playbackRate=1
 }else if(key==='lv'&&track){
  if(track.suspended){track.suspended=false;track.on=true}
  v.playbackRate=track.on?track.rate:1
  wallControls()
 }
 if(!lv){replay(false);$('light').textContent=''}
 if(v.paused&&!track?.on){
  const phase=isAtrium()?'area':traces.ed?'ed':'es'
  if(traces[phase]){active=phase;v.currentTime=traces[phase].time}
 }
 render()
 if(!v.paused){
  const scan=atrialCine()
  if(scan?.on)startAtrialReview(scan)
  else{checkLoop();follow()}
 }
}
// The source image defines the calibration. CSS zoom and pan only change its display.
let scaleGeometry='',scaleRevision=0
function checkScaleGeometry(){
 const key=JSON.stringify([v.videoWidth,v.videoHeight,region,quad,quad&&$('aspect').value,studies.a4c?.box,studies.a4c?.guided])
 if(key===scaleGeometry)return
 scaleGeometry=key;scaleRevision++
 acceptedRuler=null;scaleMarks=[];pxPerCm=0
 if(drag?.ruler)drag=null
}
function scaleValue(){
 const d=Number($('spanCm').value)
 if(scaleMarks.length!==2||!(d>0&&d<=100))return 0
 const [a,b]=scaleMarks,n=Math.hypot(a.x-b.x,a.y-b.y)
 return n>=12&&Number.isFinite(n/d)?n/d:0
}
function areaText(area,scale){
 if(!area)return ''
 return scale>0&&Number.isFinite(scale)?(area/(scale*scale)).toFixed(1)+' cm²':Math.round(area).toLocaleString()+' px²'
}
function valueFor(name){
 const record=study[name]
 if(name==='rv'&&record.ed?.rvModel&&record.es?.rvModel&&record.ed.rvModel!==record.es.rvModel)return ''
 if(name==='la'||name==='ra')return areaText(measure(record.area?.points||[],false),areaScale(record.area))
 const disks=name==='lv'&&plane!=='psax'
 const [d,s]=['ed','es'].map(k=>measure(record[k]?.points||[],disks)/(!disks&&areaScale(record.ed)&&areaScale(record.es)?areaScale(record[k])**2:1))
 if(d&&s&&record.es.time-record.ed.time>.015&&s<d)return ((1-s/d)*100).toFixed(1)+'%'
 return ''
}
function setPhase(key){
 if(!url||busy||v.seeking)return
 saxMarks=null;v.pause();scaling=false;drag=null;drawing=false;anchor=null
 if(picking)clearQuad()
 $('crop').textContent='Crop sector'
 if(track?.on)$('walls').onclick()
 active=key;addNext=false
 if(traces[key])v.currentTime=traces[key].time
 else traces[key]={time:v.currentTime,points:[],undo:[],ruler:!volumeMode()?readSector().ruler:null}
 render()
}
// Refine only the saved A4C frame. The scan keeps its original masks and
// tracking scores, so editing or changing the draft cannot move a peak.
function denseBorder(anchors,rim,arcStart,hinges){
 if(!rim?.length||hinges&&!Number.isInteger(arcStart))return null
 const start=hinges?arcStart:0,wall=hinges?anchors.slice(1,-1):anchors
 const groups=rim.length/5
 if(!Number.isInteger(groups)||!hinges&&wall.length!==groups||wall.length>groups)return null
 const path=hinges?[anchors[0]]:[]
 const at=i=>rim[(5*start+i)%rim.length]
 // Carry each anchor's tracking/edge displacement onto intervening mask
 // samples. Never follow the mask across a fitted valve.
 for(let j=0;j<wall.length-(hinges?1:0);j++){
  const a=wall[j],b=wall[(j+1)%wall.length],u=at(j*5),v=at((j+1)*5)
  for(let k=0;k<5;k++){
   const p=at(j*5+k),t=k/5
   path.push({x:p.x+(a.x-u.x)*(1-t)+(b.x-v.x)*t,y:p.y+(a.y-u.y)*(1-t)+(b.y-v.y)*t})
  }
 }
 if(hinges)path.push(wall.at(-1),anchors.at(-1))
 else path.push(path[0])
 const lengths=[0]
 for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y))
 // Leave enough space between vertices for the existing one-pixel
 // geometry guard. Very small or folded contours retain the coarse draft.
 const length=lengths.at(-1)
 if(!Number.isFinite(length)||length<90)return null
 const points=[]
 let j=1
 for(let i=0;i<72;i++){
  const d=length*i/(hinges?71:72)
  while(j<path.length-1&&lengths[j]<d)j++
  const a=path[j-1],b=path[j],t=(d-lengths[j-1])/(lengths[j]-lengths[j-1]||1)
  points.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
 }
 // Suppress grid stair steps without rounding the valve line.
 const smooth=src=>src.map((p,i)=>{
  if(hinges&&(i===0||i===71))return {...anchors[i===0?0:anchors.length-1]}
  const a=src[(i+71)%72],b=src[(i+1)%72]
  return {x:(a.x+2*p.x+b.x)/4,y:(a.y+2*p.y+b.y)/4}
 })
 return smooth(smooth(points))
}

// Read one native-resolution region only. Never retain pixels in study,
// local storage or a new canvas after the synchronous edge search.
function borderPixels(points,padding){
 const lo=k=>Math.max(0,Math.floor(Math.min(...points.map(p=>p[k]))-padding))
 const hi=k=>Math.ceil(Math.max(...points.map(p=>p[k]))+padding)
 const x=lo('x'),y=lo('y'),w=Math.min(v.videoWidth,hi('x'))-x,h=Math.min(v.videoHeight,hi('y'))-y
 if(w<=0||h<=0||w*h>1500000)return null
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 try{
  const g=canvas.getContext('2d',{willReadFrequently:true})
  if(!g)return null
  g.drawImage(v,x,y,w,h,0,0,w,h)
  const data=gray(g.getImageData(0,0,w,h).data)
  return (u,z)=>{
   // Canvas coordinates locate pixel centers at half offsets.
   const a=Math.floor(u-x-.5),b=Math.floor(z-y-.5)
   if(a<0||b<0||a+1>=w||b+1>=h)return NaN
   const i=b*w+a,fx=u-x-.5-a,fy=z-y-.5-b
   return (1-fy)*(data[i]*(1-fx)+data[i+1]*fx)+fy*(data[i+w]*(1-fx)+data[i+w+1]*fx)
  }
 }finally{canvas.width=canvas.height=0}
}

function nativeEdges(points,hinges,unit,pixel){
 const n=points.length
 const winding=Math.sign(points.reduce((s,p,i)=>{
  const q=points[(i+1)%n]
  return s+p.x*q.y-q.x*p.y
 },0))
 const at=i=>points[hinges?Math.min(n-1,Math.max(0,i)):(i+n)%n]
 const step=Math.max(1,unit*.45),radius=Math.min(8,unit*1.2)
 const offsets=points.map((p,i)=>{
  if(hinges&&(i===0||i===n-1))return null
  const a=at(i-2),b=at(i+2),len=Math.hypot(b.x-a.x,b.y-a.y)
  if(len<2)return null
  const nx=winding*(b.y-a.y)/len,ny=winding*(a.x-b.x)/len
  const read=d=>{
   const x=p.x+nx*d,y=p.y+ny*d
   return (pixel(x-ny*step,y+nx*step)+2*pixel(x,y)+pixel(x+ny*step,y-nx*step))/4
  }
  let best=14,shift=null
  for(let j=-6;j<=6;j++){
   const d=j*radius/6,inner=read(d-step),outer=read(d+step)
   // Prefer a consistent dark-to-bright transition close to the mask.
   // A lone bright pixel or a bright intracavitary patch is insufficient.
   const gradient=Math.min(outer-inner,read(d+1.6*step)-read(d-1.6*step))
   const score=Math.min(85,gradient)-.22*inner-9*Math.abs(d)/radius
   if(score>best){best=score;shift=d}
  }
  if(shift===null)return null
  // The strongest slope can be inside the bright wall. Locate the
  // cavity-side quarter of that transition, bounded by the search band.
  const low=read(shift-step),threshold=low+.25*(read(shift+step)-low)
  let edge=shift-step
  while(edge<shift+step&&read(edge)<threshold)edge+=step/4
  return {nx,ny,shift:Math.max(-radius,Math.min(radius,edge))}
 })
 let supported=0
 const moves=points.map((p,i)=>{
  const o=offsets[i]
  if(!o)return 0
  const near=[-2,-1,1,2].map(k=>hinges?offsets[i+k]:offsets[(i+k+n)%n]).filter(q=>q&&
   q.nx*o.nx+q.ny*o.ny>.7&&Math.abs(o.shift-q.shift)<=step*1.6)
  if(near.length<2)return 0
  supported++
  return .75*(2*o.shift+near.reduce((s,q)=>s+q.shift,0))/(near.length+2)
 })
 const moved=points.map((p,i)=>{
  const o=offsets[i]
  if(!o||!moves[i])return p
  const delta=(moves[(i+n-1)%n]+2*moves[i]+moves[(i+1)%n])/4
  return {x:p.x+delta*o.nx,y:p.y+delta*o.ny}
 })
 return {moved,supported}
}

function contourDraft(t,s){
 const base=measure(t.points,false)
 if(!base||!s.rim)return t
 const dense=denseBorder(t.points,s.rim,s.arcStart,t.hinges)
 const valid=(p,ref,limit)=>p&&p.every(inside)&&Math.abs(measure(p,false)/ref-1)<=limit
 if(!valid(dense,base,.09))return {...t,refinement:'coarse'}
 let points=dense,refinement='dense'
 // Only use the exact paused sample that generated the suggestion.
 if(v.paused&&!v.seeking&&Math.abs(v.currentTime-t.time)<.001){
  try{
   const unit=Math.min(9,Math.max(1,s.unit))
   const pixel=borderPixels(dense,Math.ceil(3*unit+3))
   if(pixel){
    const {moved,supported}=nativeEdges(dense,t.hinges,unit,pixel)
    if(supported>=12&&valid(moved,measure(dense,false),.08)&&valid(moved,base,.12)){
     points=moved;refinement='native'
    }
   }
  }catch(e){
   // Decoding and canvas allocation can fail on a phone.
   if(e.name!=='InvalidStateError'&&e.name!=='SecurityError'&&e.name!=='IndexSizeError'&&e.name!=='RangeError')throw e
  }
 }
 const handles=Array.from({length:10},(_,i)=>Math.round(i*(t.hinges?(points.length-1)/9:points.length/10)))
 const alternate=t.alternate||{points:t.points,hinges:t.hinges}
 return {...t,points,handles,alternate,refinement}
}

// Control indices stay attached to the measured vertices across edits.
// Each move starts from the original gesture, with zero displacement at
// adjacent controls. An open wall terminates at each annular endpoint.
function bendBorder(base,handles,index,target,hinges){
 const n=base.length,k=handles.indexOf(index),p=base[index]
 if(k<0)return null
 const points=base.map(q=>({...q}))
 for(const direction of [-1,1]){
  const adjacent=k+direction
  if(hinges&&(adjacent<0||adjacent===handles.length))continue
  const end=handles[(adjacent+handles.length)%handles.length]
  const count=((end-index)*direction+n)%n
  for(let j=0;j<count;j++){
   const i=(index+direction*j+n)%n,w=(1+Math.cos(Math.PI*j/count))/2
   points[i]={x:base[i].x+w*(target.x-p.x),y:base[i].y+w*(target.y-p.y)}
  }
 }
 return points.every(inside)&&measure(points,false)?points:null
}
function editIndices(t){
 return t.handles||t.points.map((_,i)=>i)
}
function swapDraft(t){
 const current={points:t.points,hinges:t.hinges,handles:t.handles}
 Object.assign(t,{handles:undefined},t.alternate)
 t.alternate=current;t.raw=!t.raw
}

function recordEdit(t){
 if(plane==='psax'&&chamber==='lv')clearSax()
 t.undo??=[];t.undo.push({points:t.points.map(p=>({...p})),auto:t.auto,note:t.note,hinges:t.hinges,handles:t.handles?.slice(),alternate:t.alternate,raw:t.raw,refinement:t.refinement,rvModel:t.rvModel})
 if(t.undo.length>40)t.undo.shift()
}
function handlePoint(e){
 const f=fit(),r=c.getBoundingClientRect()
 return {x:(e.clientX-r.left-f.x)/f.scale,y:(e.clientY-r.top-f.y)/f.scale}
}
function inside(p){return p.x>=0&&p.x<=c.width&&p.y>=0&&p.y<=c.height}
function magnify(p){
 const lens=$('loupe'),g=lens.getContext('2d'),b=viewer.box
 const left=b?b.left+p.x*b.scale<b.W/2:p.x<c.width/2
 lens.hidden=false;lens.style.left=left?'auto':'8px';lens.style.right=left?'8px':'auto'
 const d=48/fit().scale
 g.fillStyle='#000';g.fillRect(0,0,192,192)
 g.drawImage(v,p.x-d/2,p.y-d/2,d,d,0,0,192,192)
 g.strokeStyle='#74ffe0';g.lineWidth=3;g.beginPath();g.moveTo(72,96);g.lineTo(120,96);g.moveTo(96,72);g.lineTo(96,120);g.stroke()
}
function startTouch(e,fromViewer=false){
 if((viewer.wide&&!fromViewer)||busy||v.seeking||!v.paused||!e.isPrimary||!url)return
 const p=handlePoint(e);if(!inside(p))return
 if(saxMarks)return markSax(p)
 if(picking)return addCorner(p.x,p.y)
 if(drawing)return mark(p.x,p.y)
 if(scaling){
  if(scaleMarks.length===2)scaleMarks=[]
  scaleMarks.push(p);drag={point:p,id:e.pointerId,ruler:true}
 }else{
  const t=traces[active]
  if(!t||Math.abs(t.time-v.currentTime)>.005)return
  const scale=fit().scale
  const nearest=editIndices(t).map(i=>({i,d:Math.hypot(p.x-t.points[i].x,p.y-t.points[i].y)*scale})).sort((a,b)=>a.d-b.d)[0]
  const radius=e.pointerType==='touch'?22:t.auto?12:8
  const grab=!addNext&&nearest&&nearest.d<=radius
  addNext=false
  let index
  if(grab)index=nearest.i
  else if(t.handles){
   // Promote a nearby measured vertex. Never insert into the valve line.
   let best=Infinity
   t.points.forEach((q,i)=>{
    const d=Math.hypot(q.x-p.x,q.y-p.y)
    if(!t.handles.includes(i)&&d<best){best=d;index=i}
   })
   if(index===undefined)return
   const handles=[...t.handles,index].sort((a,b)=>a-b)
   const changed=bendBorder(t.points,handles,index,p,t.hinges)
   if(!changed)return
   recordEdit(t);t.points=changed;t.handles=handles
  }else{
   recordEdit(t)
   if(t.auto){
    let best=Infinity
    t.points.forEach((a,i)=>{
     if(plane==='sc4'&&i===t.points.length-1)return
     const b=t.points[(i+1)%t.points.length],u=b.x-a.x,w=b.y-a.y
     const f=Math.min(1,Math.max(0,((p.x-a.x)*u+(p.y-a.y)*w)/(u*u+w*w||1)))
     const d=Math.hypot(p.x-a.x-f*u,p.y-a.y-f*w)
     if(d<best){best=d;index=i+1}
    })
    if(t.hinges&&index===t.points.length)t.hinges=false
    t.points.splice(index,0,p)
   }else{index=t.points.length;t.points.push(p)}
  }
  const point=t.points[index]
  // Retain the finger offset so a near hit never snaps the outline to the finger.
  drag={point,id:e.pointerId,dx:point.x-p.x,dy:point.y-p.y,pending:grab?t:null}
  if(t.handles)Object.assign(drag,{trace:t,index,base:t.points})
 }
 if(!fromViewer)c.setPointerCapture?.(e.pointerId)
 magnify(drag.point);render()
}
function paintTrace(){
 checkScaleGeometry()
 const t=traces[active],points=scaling?scaleMarks:t?.points
 if((!points?.length&&(!t?.ruler||scaling))||!v.paused||v.seeking||(!scaling&&Math.abs(t.time-v.currentTime)>.005))return
 const factor=1/fit().scale
 if(!scaling&&autoScale&&!pxPerCm&&usableRuler(t.ruler)){
  const {a,b,depth=15,radial}=t.ruler
  ctx.save();ctx.strokeStyle='#ffde80';ctx.lineWidth=1.2*factor;ctx.beginPath()
  ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
  for(let j=0;j<=depth;j++){
   const x=a.x+(b.x-a.x)*j/depth,y=a.y+(b.y-a.y)*j/depth
   const d=factor*(j%5&&j!==depth?4:9)
   if(radial){
    const sign=b.x<a.x?-1:1
    ctx.moveTo(x,y);ctx.lineTo(x+sign*d*.7,y-d*.7)
   }else{
    ctx.moveTo(x,y);ctx.lineTo(x+(a.x<c.width/2?1:-1)*d,y)
   }
  }
  ctx.stroke();ctx.restore()
 }
 if(!points.length)return
 ctx.save();ctx.strokeStyle=scaling?'#ffdf89':active==='es'||chamber==='ra'?'#ffbc70':'#51ffda'
 ctx.lineWidth=2*factor;ctx.lineJoin='round';ctx.beginPath()
 points.forEach(p=>ctx.lineTo(p.x,p.y))
 if(!scaling&&points.length>=3){ctx.closePath();ctx.fillStyle=chamber==='ra'?'rgba(255,188,112,.1)':'rgba(80,230,215,.1)';ctx.fill()}
 ctx.stroke()
 for(const p of !scaling&&t.handles?t.handles.map(i=>points[i]):points){
  ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(p.x,p.y,(drag?.point===p?6:4)*factor,0,Math.PI*2);ctx.fill()
 }
 if(!scaling&&t.hinges)paintHinges(points,factor)
 ctx.restore()
}
function renderStudy(){
 const atrial=isAtrium(),rv=chamber==='rv',t=traces[active],apical=plane==='a4c',short=plane==='psax',sub=plane==='sc4'||(apical&&view.selectedIndex===2)
 const pair=apical?lvPair:null,volume=volumeMode()
 renderPlane(t)
 pxPerCm=scaleValue()
 for(const name of modes){
  $(name).hidden=!apical&&(name==='la'||name==='ra')
  $(name).classList.toggle('on',name===chamber);$(name).disabled=busy
  $(name+'Value').className=name==='lv'&&pair&&!valueFor('lv')?pair.grade:''
  $(name+'Value').textContent=valueFor(name)||(name==='lv'&&pair?'AI '+pair.median.toFixed(1)+'%':({lv:short?'FAC':'EF',rv:'FAC',la:'Area',ra:'Area'})[name])
 }
 $('runBox').hidden=!lv
 $('autoAction').hidden=$('autoPane').hidden
 $('rvAction').hidden=!rv||!apical||sub
 $('rvPane').hidden=!rv||!apical
 $('rvAI').hidden=sub
 $('subNote').hidden=!sub
 $('rulerBox').hidden=volume
 $('atrial').hidden=!atrial
 $('rvSource').hidden=!rv||!apical||sub||!t?.alternate||scaling
 $('rvSource').disabled=busy||v.seeking||!!t?.undo?.some(u=>u.points.length)
 $('rvSource').textContent=t?.raw?'Use refined':'Model only'
 $('atrialSource').hidden=!atrial||!t?.alternate||scaling
 $('atrialSource').disabled=busy||v.seeking||!!t?.undo?.length
 $('atrialSource').textContent=t?.raw?'Use refined':'Model only'
 $('phases').hidden=atrial||plane==='plax'
 $('traceTools').hidden=plane==='plax'
 $('aiTools').hidden=!lv
 $('efContent').hidden=!lv
 $('useTiming').hidden=!pair||lv||rv
 $('useTiming').disabled=!!traces.area
 $('useTiming').textContent='Go to LV ES'+(pair?.flag?' (flagged)':'')
 const plan=rvPlan(study.rv)
 const downloading=plan.model==='rv'&&!rvReady
 $('rvModel').disabled=busy||rvSaving||!!terminateJob
 $('rvSuggest').hidden=!apical||!rv||sub||!t||!!t.points.length||downloading||plan.different
 $('rvSuggest').disabled=$('rvModel').disabled
 $('rvRun').hidden=!plan.canRun
 $('rvRun').disabled=$('rvModel').disabled||sub||!plan.canRun
 $('rvRun').textContent=downloading?(plan.different?'Get & reanalyze':'Get & analyze'):plan.different?'Reanalyze':'Analyze RV FAC'
 $('rvSame').hidden=!plan.compare
 $('rvSame').disabled=$('rvModel').disabled||sub||!plan.compare
 $('rvSame').textContent=downloading?'Same frames · download 79 MB':'Same frames'
 const savedFAC=rv&&apical&&!sub&&plan.saved&&valueFor('rv')
 $('rvDraft').hidden=!savedFAC||plan.canRun||plan.different
 $('rvDraft').textContent=savedFAC?'Draft FAC '+savedFAC:''
 $('rvSize').textContent=[
  plan.different?'Kept '+rvName(plan.saved)+' '+(savedFAC||'border')+'. '+(plan.compare?'Reanalyze picks a new pair. Same frames keeps timing and crop. Both replace the draft.':'Clear both phases to change models.'):'',
  downloading?(plan.canRun?'First use downloads 79 MB.':'Save EchoNet-RV offline for suggestions.'):''
 ].filter(Boolean).join(' ')
 $('rvSize').hidden=!$('rvSize').textContent
 $('rvClear').hidden=!traces.ed&&!traces.es
 $('rvClear').disabled=busy
 $('view').disabled=busy||!!study.rv.ed||!!study.rv.es
 $('rvStatus').textContent=rvNotice
 $('autoScale').disabled=scaling||!!pxPerCm
 const radial=t?.ruler?.radial&&usableRuler(t.ruler)&&autoScale&&!pxPerCm&&!scaling?t.ruler:null
 $('confirmDepth').hidden=!radial
 $('confirmDepth').disabled=busy||v.seeking||!v.paused||!radial||Math.abs(t.time-v.currentTime)>.005
 if(radial)$('confirmDepth').textContent=acceptsDepth(radial)?'Remove '+radial.depth+' cm scale':'Confirm '+radial.depth+' cm depth'
 $('depthNote').hidden=!radial
 if(radial)$('depthNote').textContent=acceptsDepth(radial)?'Diagonal ruler · '+radial.step.toFixed(1)+' px/cm.':'Check the printed depth and yellow scale. Confirm only if the full depth is '+radial.depth+' cm and each interval is 1 cm.'
 $('scaleStart').textContent=scaling?'Finish scale':pxPerCm?'Replace scale':'Set scale'
 $('scaleClear').hidden=!scaleMarks.length
 $('scaleHelp').textContent=scaling?(scaleMarks.length<2?'Tap two ruler marks on the video. Enter their separation in cm.':'')+(pxPerCm?'Scale: '+pxPerCm.toFixed(1)+' pixels/cm. Tap Finish scale.':scaleMarks.length===2?'Use marks further apart and a positive distance. Tap again to restart.':''):pxPerCm?pxPerCm.toFixed(1)+' pixels/cm for this clip.':'A manual scale applies to the whole clip. Set it only at fixed zoom.'
 $('scaleInput').hidden=!scaling
 $('rulerBox').open=scaling||$('rulerBox').open
 for(const k of ['ed','es','area']){
  const o=$(k),a=traces[k],txt=k==='area'?chamber.toUpperCase():k.toUpperCase()
  o.classList.toggle('on',active===k)
  o.textContent=a?txt+' '+a.time.toFixed(2)+' s':k==='area'?'Trace '+txt+' here':'Start '+txt
  o.disabled=busy||!!stream||!v.videoWidth||v.seeking||scaling
 }
 $('editRow').hidden=!t||scaling
 if(!t||scaling||!t.points.length)addNext=false
 $('addPoint').hidden=!t?.points.length
 $('addPoint').setAttribute?.('aria-pressed',String(addNext))
 $('addPoint').textContent=addNext?'Cancel add':'Add point'
 $('undo').disabled=!t?.undo?.length
 $('hint').hidden=!scaling&&!active
 $('hint').textContent=scaling?'Scale · '+scaleMarks.length+'/2 marks':active?chamber.toUpperCase()+' · '+(atrial?'Area':active.toUpperCase())+' · '+(t.handles?t.handles.length+' handles':t.points.length+' points'):''
 $('help').textContent=scaling?'Use a straight-on image at fixed zoom. Calibration assumes equal horizontal and vertical scale.':
  !apical?guidedHelp(t):
  t?.handles?(t.refinement==='native'?'Source edges used where visible. ':'No source adjustment. Check weak edges. ')+'Drag a handle to reshape the wall. Add a point for local control.':
  t?.refinement==='coarse'?'Dense outline unavailable. Review the original draft.':
  t?(t.auto?'Review the suggested outline. Drag a point to adjust or tap a missing edge.':'Tap at least 6 points from hinge to hinge around the inner border. Drag to adjust.'):
  atrial?'Pause at maximum '+chamber.toUpperCase()+' size before '+(chamber==='la'?'mitral':'tricuspid')+' opening. Exclude '+(chamber==='la'?'pulmonary veins and appendage.':'caval veins and appendage.'):
  'Set ED first, then scrub to ES in the same beat. Trace from one '+(lv?'mitral':'tricuspid')+' hinge around the apex to the other.'
 const ruler=traces.area?.ruler,value=valueFor(chamber),label=short?'PSAX '+chamber.toUpperCase()+' FAC':plane==='sc4'&&!rv?'SC4 LV EF · exploratory':atrial?chamber.toUpperCase()+' area':lv?'Manual LV EF':sub?'RV area change':traces.ed?.auto||traces.es?.auto?'Draft RV FAC':'RV FAC'
 $('result').textContent=value?label+' '+value+(rv&&apical&&plan.saved?' · '+rvName(plan.saved):''):''
 const ed=measure(traces.ed?.points||[],volume),es=measure(traces.es?.points||[],volume)
 $('detail').textContent=t&&t.points.length>=6&&!measure(t.points,volume)?'Invalid outline. Check for crossing or duplicate points.':
  atrial?value?(pxPerCm?'Manual scale.':autoScale&&ruler?scaleNote(ruler):'No verified scale. Set cm² below.'):'The last point closes to the first across the valve plane.':
  ed&&es&&!value?'Check phase order and borders. ES must follow ED and be smaller.':
  (rv||short)&& (ed||es)?((!pxPerCm&&autoScale&&(traces.ed?.ruler||traces.es?.ruler))?scaleNote(t?.ruler||traces.ed?.ruler||traces.es?.ruler)+' ':'')+'ED '+(areaText(ed,areaScale(traces.ed))||'...')+' · ES '+(areaText(es,areaScale(traces.es))||'...'):
  volume?'Single-plane Simpson method · 20 discs':'FAC uses the difference in areas divided by ED area.'
}
function currentRuler(r){
 if(!r?.a||!r.b||r.revision!==scaleRevision||!Number.isFinite(r.step)||r.step<=0)return false
 const length=Math.hypot(r.b.x-r.a.x,r.b.y-r.a.y)
 return Math.abs(length/(r.step*(r.radial?r.depth:15))-1)<.02
}
function compatibleScale(a,b){
 return Math.max(a.step,b.step)<1.04*Math.min(a.step,b.step)&&
  (!a.radial||!b.radial||a.depth===b.depth)
}
function usableRuler(r){
 if(!currentRuler(r)||scaleMarks.length||scaling)return false
 if(!isAtrium()&&r!==study.la?.area?.ruler&&r!==study.ra?.area?.ruler)return true
 // LA and RA can be saved on different frames of the same clip.
 return [study.la?.area?.ruler,study.ra?.area?.ruler].every(other=>!currentRuler(other)||compatibleScale(r,other))
}
function acceptsDepth(ruler){
 return !!acceptedRuler&&acceptedRuler.depth===ruler.depth&&compatibleScale(acceptedRuler,ruler)
}
function scaleNote(ruler){
 if(!usableRuler(ruler))return 'Scale uncertain. Check the ruler or set a manual scale.'
 if(!ruler.radial)return 'Draft scale '+ruler.step.toFixed(1)+' px/cm. Verify yellow ticks span 0 to 15 cm.'
 return acceptsDepth(ruler)?'Confirmed depth '+ruler.depth+' cm.':'Diagonal ruler detected. Check the depth below.'
}
function areaScale(trace){
 if(scaling)return 0
 if(pxPerCm)return pxPerCm
 const ruler=trace?.ruler
 if(!autoScale||!usableRuler(ruler)||ruler.radial&&!acceptsDepth(ruler))return 0
 return ruler.step
}
function mapAtrialPoint(p,box,flip){
 return {x:box.x+(flip?112-p.x:p.x)*box.side/112,y:box.y+p.y*box.side/112}
}
let sectorCanvas
function readSector(){
 checkScaleGeometry()
 const w=Math.min(648,v.videoWidth),ratio=v.videoWidth/w,h=Math.round(v.videoHeight/ratio)
 sectorCanvas??=document.createElement('canvas')
 if(sectorCanvas.width!==w||sectorCanvas.height!==h){sectorCanvas.width=w;sectorCanvas.height=h}
 const g=sectorCanvas.getContext('2d',{willReadFrequently:true})
 g.drawImage(v,0,0,w,h)
 const pixels=gray(g.getImageData(0,0,w,h).data)
 const evidence={}
 const depth=depthLadder(pixels,w,h,evidence)
 const {x,y,side}=sectorSquare(pixels,w,h,depth)
 // Only a vertical ruler describes the crop's top and bottom.
 const diagonal=radialRuler(pixels,w,h)
 const scale=evidence.conflict||depth&&diagonal&&!compatibleScale(depth,diagonal)?null:depth||diagonal
 const point=p=>({x:p.x*ratio,y:p.y*v.videoHeight/h})
 const ruler=scale&&{revision:scaleRevision,a:point(scale.a),b:point(scale.b),step:scale.step*ratio}
 if(scale?.radial){
  ruler.depth=scale.depth;ruler.radial=true
  ruler.step=Math.hypot(ruler.a.x-ruler.b.x,ruler.a.y-ruler.b.y)/scale.depth
 }
 return {box:{x:x*ratio,y:y*ratio,side:side*ratio},ruler}
}
function initStudy(){
 initAtrialReview()
 const rvKey='pocket-rv-model-'+location.pathname.replace(/index\.html$/,'')
 try{
  const saved=localStorage.getItem(rvKey)
  if(saved==='compactRV'||saved==='rv')$('rvModel').value=saved
 }catch{}
 $('rvModel').onchange=()=>{
  try{localStorage.setItem(rvKey,$('rvModel').value)}catch{}
  rvNotice=''
  render()
 }
 $('confirmDepth').onclick=()=>{
  const t=traces[active],r=t?.ruler
  if(!r?.radial||!usableRuler(r)||busy||!autoScale||scaling||pxPerCm||v.seeking||!v.paused||Math.abs(t.time-v.currentTime)>.005)return
  acceptedRuler=acceptsDepth(r)?null:{depth:r.depth,step:r.step}
  render()
 }
 $('autoScale').onchange=()=>{autoScale=$('autoScale').checked;acceptedRuler=null;render()}
 $('autoFrame').onchange=()=>{study.guided=$('autoFrame').checked;render()}
 $('longScan').onchange=()=>{
  if(url&&Number.isFinite(v.duration)&&!busy){
   applyRange(null,'start',$('longScan').checked)
  }else render()
 }
 $('plane').onchange=changeView
 $('boxSize').onchange=()=>{study.box=$('boxSize').value;if(plane==='a4c')study.guided=$('autoFrame').checked=false;if(plane==='plax'){study.ef=null;study.notice=''}render()}
 $('autoRun').onclick=()=>{
  if(!atrialCine())return analyzePlane(false)
  startAtrialReview(traces.scan)
  if(v.paused)return $('play').onclick()
  render()
 }
 $('autoHere').onclick=()=>analyzePlane(true)
 $('fitWall').onclick=fitWall
 clearStudy()
 for(const k of modes)$(k).onclick=()=>choose(k)
 for(const k of ['ed','es','area'])$(k).onclick=()=>setPhase(k)
 $('addPoint').onclick=()=>{addNext=!addNext;render()}
 $('useTiming').onclick=()=>{if(lvPair)seek((lvPair.start||0)+lvPair.es/50)}
 $('scaleStart').onclick=()=>{
  saxMarks=null;v.pause();active='';scaling=!scaling
  if(scaling){scaleMarks=[];acceptedRuler=null}
  render()
 }
 $('scaleClear').onclick=()=>{scaleMarks=[];scaling=false;render()}
 $('spanCm').oninput=render
 $('view').onchange=render
 $('rvSource').onclick=()=>{
  const t=traces[active]
  if(chamber!=='rv'||plane!=='a4c'||!t?.alternate||t.undo.some(u=>u.points.length)||busy||v.seeking||scaling)return
  swapDraft(t);setPhase(active)
 }
 $('rvRun').onclick=()=>analyzeRV()
 $('rvSame').onclick=()=>analyzeRV(null,true)
 $('rvSuggest').onclick=()=>analyzeRV(active)
 $('saveRV').onclick=()=>saveVideoModel('rv')
 $('savePlax').onclick=()=>saveVideoModel('plax')
 $('rvClear').onclick=()=>{study.rv=traces={};active='';rvNotice='';render()}
 c.onpointerdown=startTouch
 c.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const p=handlePoint(e)
  p.x+=drag.dx||0;p.y+=drag.dy||0
  if(!inside(p))return
  const {trace,index,base}=drag
  if(drag.pending&&Math.hypot(p.x-drag.point.x,p.y-drag.point.y)*fit().scale<2)return
  const changed=trace&&bendBorder(base,trace.handles,index,p,trace.hinges)
  if(trace&&!changed)return
  if(drag.pending){recordEdit(drag.pending);drag.pending=null}
  if(trace){
   trace.points=changed;drag.point=changed[index]
  }else Object.assign(drag.point,p)
  magnify(p);render()
 }
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{drag=null;$('loupe').hidden=true;render()}
 $('undo').onclick=()=>{if(plane==='psax'&&chamber==='lv')clearSax();const t=traces[active];if(t?.undo?.length)Object.assign(t,t.undo.pop());if(t&&!t.points.length)t.auto=false;render()}
 $('reset').onclick=()=>{if(plane==='psax'&&chamber==='lv')clearSax();if(isAtrium()){study.notice='';delete traces.scan}if(chamber==='rv')rvNotice='';delete traces[active];active='';render()}
}

const rvCacheName='rv-fac-v1:'+location.pathname.replace(/index\.html$/,'')
function rvKey(e){return new URL(e.name+'?hash='+e.sum,location.href).href}
async function rvManifest(model='rv'){
 if(!localCache)throw Error('Finish offline setup first.')
 const res=await localCache.match(new URL(model+'.json',location.href).href)
 const entries=res&&await res.json()
 if(entries?.length!==(model==='rv'?8:7))throw Error(model.toUpperCase()+' model unavailable in this build.')
 return entries
}
async function checkRV(model='rv'){
 try{
  const entries=await rvManifest(model),cache=await caches.open(rvCacheName)
  for(const e of entries)if(!await cache.match(rvKey(e)))return
  if(model==='plax'){markPlax();render();return}
  rvReady=true;$('rvMeter').textContent='Saved on device';$('saveRV').textContent='Verify RV';render()
 }catch{}
}
async function rvBytes(check,progress,model='rv'){
 const entries=await rvManifest(model),cache=await caches.open(rvCacheName)
 const out=new Uint8Array(entries.reduce((a,b)=>a+b.size,0))
 let offset=0
 for(const e of entries){
  check()
  let ok=false
  for(let attempt=0;attempt<2;attempt++){
   const hit=await cache.match(rvKey(e))
   const res=hit||await fetch(rvKey(e),{cache:'no-store',signal:AbortSignal.timeout(90000)})
   if(!res.ok)throw Error('Model download interrupted. Reconnect and retry.')
   const data=await res.arrayBuffer()
   check()
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
   if(data.byteLength!==e.size||digest!==e.sum){await cache.delete(rvKey(e));if(model==='plax')plaxReady=false;else rvReady=false;continue}
   if(!hit)await cache.put(rvKey(e),new Response(data))
   out.set(new Uint8Array(data),offset);offset+=data.byteLength
   progress(offset/out.length);ok=true;break
  }
  if(!ok)throw Error('Model file check failed. Retry online.')
 }
 if(model==='plax'){markPlax();return out}
 rvReady=true;$('rvMeter').textContent='Saved on device';$('saveRV').textContent='Verify RV'
 return out
}
function pickRV(masks,fps){
 // Look for a local maximum followed by the next minimum within one contraction.
 const valid=m=>m&&!m.cut&&!m.split&&m.x<43&&m.y<85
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
 if($('rvBox').value==='auto'&&v.videoWidth>1.27*v.videoHeight){
  const side=v.videoHeight*1.12
  return {x:(v.videoWidth-side)/2,y:(v.videoHeight-side)/2,side}
 }
 const side=Math.min(v.videoWidth,v.videoHeight)*(Number($('rvBox').value)||.8)
 return {x:(v.videoWidth-side)/2,y:(v.videoHeight-side)/2,side}
}
function rvPreview(){
 if(($('rvBox').value==='auto'&&v.videoHeight>v.videoWidth*1.2)||chamber!=='rv'||view.selectedIndex===2||active||scaling||!v.videoWidth)return
 const {x,y,side}=rvCrop()
 ctx.save();ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.rect(0,0,c.width,c.height);ctx.rect(x,y,side,side);ctx.fill('evenodd')
 ctx.strokeStyle='#a3e9ff';ctx.lineWidth=1.4/fit().scale;ctx.strokeRect(x,y,side,side);ctx.restore()
}
function markPlax(){
 plaxReady=true;$('plaxMeter').textContent='Saved on device';$('savePlax').textContent='Verify PLAX'
}
async function saveVideoModel(name){
 const plax=name==='plax',size=plax?'63 MB':'79 MB'
 if(rvSaving||busy||worker||terminateJob)return
 rvSaving=true;render()
 const meter=$(name+'Meter'),bar=$(name+'Bar')
 bar.hidden=false;bar.value=0;meter.textContent='Checking files...'
 try{
  const model=await rvBytes(()=>{},f=>{bar.value=Math.round(100*f);meter.textContent=bar.value+'% · '+size},name)
  meter.textContent='Verifying model...'
  await job(null,null,model,name)
  meter.textContent='Verified · '+size+' on device'
 }catch(e){meter.textContent=e.message;$('modelSetup').open=true;$('setupState').textContent='Check '+name.toUpperCase()}
 finally{rvSaving=false;bar.hidden=true;render()}
}
function rvName(model){return model==='compactRV'?'Compact':'EchoNet-RV'}
function rvPlan(record){
 const model=$('rvModel').value==='rv'?'rv':'compactRV'
 const phases=[record.ed,record.es]
 const saved=record.ed?.rvModel||record.es?.rvModel
 const different=!!saved&&saved!==model
 // Only an explicit new run may replace an untouched pair. A single
 // suggestion, an edited phase or a model-only toggle stays protected.
 const compare=different&&phases.every(t=>t?.rvModel===saved&&t.rvInput&&t.auto&&!t.raw&&!t.undo.length)
 const canRun=phases.every(t=>!t?.points.length)||compare
 return {model,saved,different,canRun,compare}
}
async function analyzeRV(single,same=false){
 if(rvSaving||busy||terminateJob||!url||plane!=='a4c'||chamber!=='rv'||view.selectedIndex===2)return
 const {model:mode,different,canRun,compare,saved}=rvPlan(traces)
 if((single?different:!canRun)||(same&&(!compare||single)))return
 const compact=mode==='compactRV',name=rvName(mode)
 const prior=same?rvName(saved)+' '+valueFor('rv'):''
 const restore=compare&&traces[active]?active:''
 const id=runId,check=()=>{if(id!==runId)throw Error('Stopped')}
 const progress=(value,title)=>{
  check();$('rvProgress').hidden=false;$('rvProgress').value=Math.round(value)
  rvNotice=Math.floor(value)+'% · '+title;$('rvStatus').textContent=rvNotice
 }
 const {start,length}=scanRange('rv')
 const fps=12,T=single?1:same?2:sampleCount('rv',length,fps)
 const flipped=same?traces.ed.rvInput.flipped:$('mirror').checked
 const timeAt=i=>single?traces[single].time:same?(i?traces.es:traces.ed).time:start+i/fps
 v.pause();active=single||'';scaling=false;lock(true)
 try{
  if(!single&&!same&&(!Number.isFinite(v.duration)||T<12))throw Error('Use a clip of at least one second.')
  checkpoint('preparing RV');progress(0,'Preparing RV model')
  const model=compact?await atrialBytes():await rvBytes(check,f=>progress(28*f,'Checking RV files'))
  check()
  const temp=document.createElement('canvas');temp.width=temp.height=112
  if(single&&(!traces[single]||traces[single].points.length))throw Error('Select an empty RV phase first.')
  await moveTo(timeAt(0))
  check()
  const rulers=[]
  const autoBox=v.videoHeight>v.videoWidth*1.2&&$('rvBox').value==='auto'
  const g=temp.getContext('2d',{willReadFrequently:true}),box=same?traces.ed.rvInput.box:autoBox?readSector().box:rvCrop(),data=new Uint8Array(T*12544)
  if(flipped){g.translate(112,0);g.scale(-1,1)}
  let hot=0,motion=0
  checkpoint('reading RV frames')
  for(let i=0;i<T;i++){
   if(!single)await moveTo(timeAt(i))
   check()
   rulers.push(readSector().ruler)
   g.fillStyle='black';g.fillRect(0,0,112,112)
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
  const {masks}=await job(data,(_,f,k,n)=>progress(40+58*f,'Tracing RV '+k+' / '+n),model,mode)
  check()
  const draft=(m,time,ruler)=>{
   const map=p=>mapAtrialPoint(p,box,flipped)
   const points=m?.points.map(map)
   if(!m||m.cut||m.split||m.x>=43||m.y>=85||!points.every(inside)||!measure(points,false))throw Error('No usable RV border. Tap to trace manually.')
   return contourDraft({time,ruler,points,auto:true,rvModel:mode,undo:[]},{rim:m.rim?.map(map),unit:box.side/112})
  }
  if(single){
   const t=traces[single]
   if(!t||t.points.length||Math.abs(t.time-v.currentTime)>.005)throw Error('Return to the saved phase before suggesting a border.')
   const suggestion=draft(masks[0],t.time,rulers[0])
   recordEdit(t);Object.assign(t,suggestion,{undo:t.undo})
   rvNotice=name+' · Draft '+single.toUpperCase()+' border. Inspect and adjust before use.'
   return
  }
  const pair=same?{i:0,j:1}:pickRV(masks,fps),next={}
  // Process ES first so ED is visible when the pair is committed.
  for(const [key,index] of [['es',pair.j],['ed',pair.i]]){
   const time=timeAt(index)
   await moveTo(time);check()
   next[key]=draft(masks[index],time,rulers[index])
   next[key].rvInput={box,flipped}
  }
  const scaled=areaScale(next.ed)&&areaScale(next.es)
  const size=t=>measure(t.points,false)/(scaled?areaScale(t)**2:1)
  if(!(size(next.es)<size(next.ed)))throw Error('No usable RV contraction after review. Trace both phases manually.')

  study.rv=traces=next;active='ed'
  const info=same?'Same frames. Previous draft '+prior+'.':'Draft from '+pair.count+' candidate '+(pair.count===1?'pair':'pairs')+'.'
  rvNotice=name+' · '+(hot>=(same?1:3)?'Possible glare. ':'')+(pair.wide?'Wide variation. ':'')+info+' Check ED and ES. Clear a phase to redraw it.'
 }catch(e){
  if(id!==runId)return
  rvNotice=name+' · '+e.message+(compact?' Try EchoNet-RV or trace manually.':'')
  if(restore){
   try{await moveTo(traces[restore].time);check();active=restore}catch{}
  }
 }
 finally{if(id===runId){checkpoint('');$('rvProgress').hidden=true;lock(false);render()}}
}

// The centered square is independent of the A4C LV perspective/crop controls.
function frameBox(){
 const side=Math.min(v.videoWidth,v.videoHeight)*Number(study.box)
 return {x:(v.videoWidth-side)/2,y:(v.videoHeight-side)/2,side}
}
function framePreview(){
 if((plane!=='plax'&&!isAtrium())||active||scaling||!v.videoWidth)return
 if(isAtrium()&&(study.guided||traces.scan?.on))return
 const {x,y,side}=frameBox()
 ctx.save();ctx.strokeStyle='#7debe1';ctx.lineWidth=1.5/fit().scale
 ctx.strokeRect(x,y,side,side);ctx.restore()
}
function renderPlane(t){
 const plax=plane==='plax',guided=plane==='sc4'||plane==='psax'
 $('planeNote').hidden=!guided
 $('planeNote').textContent=plane==='psax'?'Exploratory slice FAC. Keep the same level in ED and ES. No global EF or standard RV-focused FAC.':
 'Exploratory SC4 only. LV EF assumes a visible apex and circular discs. Foreshortening can bias the estimate.'
 $('fitWall').hidden=!guided||!t||scaling||t.auto
 $('fitWall').disabled=busy||!t||t.points.length<(volumeMode()?3:4)||v.seeking
 $('fitNote').textContent=guided&&t?.note||''
 $('autoPane').hidden=!plax&&!isAtrium()
 $('autoFrameLabel').hidden=plax
 $('autoTitle').textContent=plax?'PLAX · LV EF':'A4C · Atrial areas'
 $('plaxValue').textContent=plax&&study.ef?'Draft LV EF '+study.ef.toFixed(1)+'%':''
 $('autoHelp').textContent=plax?'Center the entire PLAX sector. Up to 4.27 s at 15 frames/s. Experimental video estimate without tracing or confidence score.':
  'RV on left. Review both drafts from the selected range.'
 $('autoRun').textContent=plax?(plaxReady?'Analyze PLAX EF':'Download & analyze · 63 MB'):'Analyze LA + RA'
 $('flipLabel').hidden=plax
 const replay=isAtrium()&&!!traces.scan
 if(replay)$('autoRun').textContent='Play '+chamber.toUpperCase()+' track'
 $('autoRun').hidden=replay&&!v.paused&&traces.scan.on
 $('autoHere').hidden=plax||!!traces.area?.points.length
 $('autoHere').disabled=busy||rvSaving||!!terminateJob||$('autoHere').hidden||v.seeking
 $('autoRun').disabled=busy||rvSaving||!!terminateJob||scaling
 $('autoStatus').textContent=study.notice
}
async function atrialBytes(file='atria.bin'){
 if(!localCache)throw Error('Finish offline setup first.')
 const res=await localCache.match(new URL(file,location.href).href)
 if(!res)throw Error('Atrial model missing. Reopen online.')
 const data=await res.arrayBuffer()
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
 if(digest!==res.headers.get('X-PE-SHA'))throw Error('Atrial file check failed. Reopen online.')
 return new Uint8Array(data)
}
// Rank local maxima in native video area, so a changing crop cannot itself
// produce a peak. Require distinct supporting frames and suppress nearby
// peaks without counting them as separate heartbeats.
function atrialPeaks(samples,fps){
 const candidates=[]
 for(let i=1;i<samples.length-1;i++){
  const b=samples[i]
  if(!b||b.repeat)continue
  let j=i+1
  while(samples[j]?.repeat)j++
  const a=samples[i-1],c=samples[j]
  if(!a||!c||j-i>fps*.16||[a,c].some(m=>m.size<b.size*.6||m.size>b.size*1.45||Math.hypot(m.x-b.x,m.y-b.y)>.35*Math.sqrt(b.size)))continue
  const span=axis=>Math.max(...b.points.map(p=>p[axis]))-Math.min(...b.points.map(p=>p[axis]))
  if(span('y')>2*span('x'))continue
  const area=(a.size+2*b.size+c.size)/4
  const quality=(b.hinges ? .1 : 0)+.12*(b.edge||0)
  candidates.push({i,area,score:area*(1+quality)})
 }
 const peaks=[]
 for(const b of candidates.sort((a,b)=>b.score-a.score)){
  if(peaks.some(p=>Math.abs(b.i-p.i)<fps*.32))continue
  const local=samples.slice(Math.max(0,b.i-3),b.i+4)
  if(local.some(m=>m&&m.size>samples[b.i].size*1.10))continue
  // Both the rise and the fall must be visible, without crossing gaps.
  const lower=dir=>{
   for(let j=1;j<=Math.ceil(fps*.2);j++){
    const m=samples[b.i+dir*j]
    if(!m)return false
    if(m.size<samples[b.i].size*.97)return true
   }
   return false
  }
  if(!lower(-1)||!lower(1))continue
  peaks.push(b)
 }
 return peaks.map(p=>p.i)
}
function atrialScan(masks,frames,k,flip,fps){
 const samples=masks.map((m,i)=>{
  const a=m[k]
  if(!a)return null
  const {time,crop,ruler}=frames[i],center=mapAtrialPoint(a,crop,flip)
  const map=pts=>pts.map(p=>mapAtrialPoint(p,crop,flip))
  let points=map(a.points),hinges=!!a.hinges,matches=a.matches||0
  if(!points.every(inside)||!measure(points,false)){
   if(!a.original)return null
   points=map(a.original);hinges=false;matches=0
  }
  const size=measure(points,false)
  if(!size||!points.every(inside))return null
  const raw=(hinges||matches)&&a.original?map(a.original):null
  const original=raw&&raw.every(inside)&&measure(raw,false)?raw:null
  return {time,ruler,points,original,size,hinges,matches,edge:a.edge,repeat:a.repeat,
   rim:a.rim&&map(a.rim),arcStart:a.arcStart,unit:crop.side/112,...center}
 })
 // An open leaflet can make the mask extend through the annulus. Screen
 // abrupt elongation relative to this clip, independently for each atrium.
 const depth=s=>{
  const ys=s.points.map(p=>p.y)
  return Math.max(...ys)-(s.hinges?(ys[0]+ys.at(-1))/2:Math.min(...ys))
 }
 const lengths=samples.filter(s=>s&&!s.repeat).map(depth).sort((a,b)=>a-b)
 if(lengths.length>=8){
  const typical=lengths[Math.floor(lengths.length/2)]
  samples.forEach((s,i)=>{if(s&&depth(s)>1.24*typical)samples[i]=null})
 }
 const peaks=atrialPeaks(samples,fps)
 return {samples,peaks,start:frames[0].time,step:1/fps,on:true}
}
// Rank each atrium independently. A supported hinge fit near its own
// peak is preferred to a larger area that may include an open leaflet.
// Neither the area curve nor the ridge detects true valve opening.
function atrialPhase(scan,viable,k){
 const supported=scan.peaks.find(i=>{
  const s=scan.samples[i]
  return s.hinges&&s.edge>=.25&&s.matches>=4
 })
 return supported??scan.peaks[0]??peakArea(viable,k)
}
// A shared time is descriptive only. Never overwrite either selection.
function pairedAtrialFrame(la,ra){
 const i=la?.peaks[0]
 if(i===undefined||i!==ra?.peaks[0])return -1
 return [la,ra].every(scan=>scan.samples[i]?.hinges&&scan.samples[i].matches>=4)?i:-1
}
function atrialDraft(s){
 const copy=points=>points.map(p=>({...p}))
 const alternate=s.original?{points:copy(s.original),hinges:false}:null
 return contourDraft({time:s.time,ruler:s.ruler,points:copy(s.points),auto:true,undo:[],hinges:s.hinges,alternate,raw:false},s)
}
function atrialCine(){
 return isAtrium()&&plane==='a4c'&&!busy&&!scaling&&traces.scan
}
function atrialIndex(scan,time){
 return Math.round((time-scan.start)/scan.step)
}
function atrialLoop(){
 const scan=atrialCine()
 if(!scan?.on||v.paused||v.seeking||clipRanges.get('atria')?.loop!==undefined)return
 if(v.currentTime<scan.start-.001||v.currentTime>=scan.start+scan.samples.length*scan.step){
  mediaTime=null;v.currentTime=scan.start
 }
}
function drawAtrialReview(time){
 const scan=atrialCine()
 $('atrialReview').hidden=!scan
 if(!scan)return
 const {samples,peaks,on}=scan,i=atrialIndex(scan,time),s=samples[i],t=traces.area
 const editing=active==='area',edited=!!t?.undo?.length
 const isSaved=t&&Math.abs(t.time-time)<.005
 const color=chamber==='la'?'#51ffda':'#ffc16a'
 const area=editing&&isSaved?measure(t.points,false):s?.size
 const phase=editing&&isSaved?t:s
 $('atrialToggle').textContent=on?'Hide track':'Show track'
 $('atrialPeak').disabled=!peaks.length||v.seeking
 const n=peaks.indexOf(i)
 $('atrialPeak').textContent=peaks.length?(peaks.length===1?'Go to peak':n<0?'Best peak':'Peak '+(n+1)+' / '+peaks.length):'No peaks'
 $('atrialUse').disabled=!s||!v.paused||v.seeking||edited||isSaved&&editing||!on
 $('atrialUse').textContent=edited?'Edits kept':'Use frame'
 const label=phase?.raw?'Model only':phase?.hinges?'White dots = estimated hinges':'Check valve line'
 $('atrialInfo').textContent=!on?'Track hidden. Saved outline kept.':!s?'No border at this time.':chamber.toUpperCase()+' '+(areaText(area,areaScale(phase))||'Check border')+' · '+label+(editing&&edited&&isSaved?' · Edited':phase?.raw||s.matches>=4?'':' · Single frame')
 const graph=$('atrialCurve'),g=graph.getContext?.('2d')
 if(g){
  const w=graph.width,h=graph.height,x=j=>9+(w-18)*j/(samples.length-1)
  const sizes=samples.filter(Boolean).map(m=>m.size),lo=Math.min(...sizes)*.97,hi=Math.max(...sizes)
  const y=j=>h-8-(h-16)*(samples[j].size-lo)/(hi-lo)
  g.clearRect(0,0,w,h);g.strokeStyle=color;g.lineWidth=3;g.beginPath()
  samples.forEach((a,j)=>{if(a)samples[j-1]?g.lineTo(x(j),y(j)):g.moveTo(x(j),y(j))})
  g.stroke()
  for(const j of peaks){
   g.fillStyle=color;g.beginPath();g.arc(x(j),y(j),5,0,2*Math.PI);g.fill()
  }
  if(s){
   g.strokeStyle='white';g.lineWidth=2;g.beginPath();g.moveTo(x(i),0);g.lineTo(x(i),h);g.stroke()
  }
 }
 if(!on||!s||editing||v.seeking)return
 const factor=1/fit().scale
 ctx.save();ctx.lineWidth=2*factor;ctx.strokeStyle=color;ctx.beginPath()
 s.points.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.stroke()
 if(s.hinges)paintHinges(s.points,factor)
 ctx.restore()
}
function paintHinges(points,factor){
 for(const p of [points[0],points.at(-1)]){
  ctx.beginPath();ctx.arc(p.x,p.y,4.5*factor,0,Math.PI*2)
  ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#152939';ctx.lineWidth=1.4*factor;ctx.stroke()
 }
}
function startAtrialReview(scan){
 scan.on=true;active=''
 // An unrelated chamber may have left the playhead outside this scan.
 const i=atrialIndex(scan,v.currentTime)
 if(i<0||i>=scan.samples.length||v.paused&&!scan.samples[i]){
  const first=scan.samples.find(Boolean)
  if(first)v.currentTime=first.time
 }
 checkLoop();follow()
}
function initAtrialReview(){
 $('atrialSource').onclick=()=>{
  const t=traces.area
  if(!isAtrium()||!t?.alternate||t.undo.length||busy||v.seeking||scaling)return
  swapDraft(t)
  study.notice=chamber.toUpperCase()+(t.raw?' original model.':t.hinges?' estimated hinges.':' refined border.')+' Check the valve line.'
  setPhase('area')
 }
 $('atrialToggle').onclick=()=>{
  const scan=atrialCine()
  if(!scan)return
  scan.on=!scan.on
  if(scan.on)startAtrialReview(scan)
  else{stopFollow();if(loopingRange())follow()}
  render()
 }
 $('atrialPeak').onclick=()=>{
  const scan=atrialCine()
  if(!scan?.peaks.length)return
  const p=scan.peaks,at=p.indexOf(atrialIndex(scan,v.currentTime))
  scan.on=true;seek(scan.samples[p[(at+1)%p.length]].time)
 }
 $('atrialCurve').onclick=e=>{
  const scan=atrialCine()
  if(!scan)return
  const r=$('atrialCurve').getBoundingClientRect()
  const f=Math.max(0,Math.min(1,((e.clientX-r.left)/r.width*620-9)/602))
  scan.on=true;seek(scan.start+Math.round(f*(scan.samples.length-1))*scan.step)
 }
 $('atrialUse').onclick=async()=>{
  const scan=atrialCine()
  if(!scan)return
  const s=scan.samples[atrialIndex(scan,v.currentTime)]
  if(!s||!scan.on||!v.paused||v.seeking||traces.area?.undo?.length)return
  // The scrubber can be between samples. Seek before reading pixels,
  // then check the scan and any edits again before committing the draft.
  if(s.rim&&Math.abs(v.currentTime-s.time)>.00001){
   try{await moveTo(s.time)}catch(e){if(scan===atrialCine()){study.notice=e.message;render()}return}
   if(scan!==atrialCine()||!scan.on||!v.paused||v.seeking||Math.abs(v.currentTime-s.time)>.001||traces.area?.undo?.length)return
  }
  traces.area=atrialDraft(s);traces.area.saved=true;study.notice=chamber.toUpperCase()+' draft updated. Review both valve lines.'
  setPhase('area')
 }
}
function peakArea(masks,k){
 // Require support on both sides to avoid selecting a one-frame spike or an incomplete beat.
 const a=masks.map(m=>m[k])
 if(a.length===1)return a[0]?0:-1
 let best=-1,score=0
 for(let i=1;i<a.length-1;i++){
  const b=a[i]
  if(!b)continue
  // A tall narrow atrial contour can have crossed the valve into the ventricle.
  if(k==='ra'&&b.points){
   const span=axis=>Math.max(...b.points.map(p=>p[axis]))-Math.min(...b.points.map(p=>p[axis]))
   if(span('y')>2*span('x'))continue
  }
  const neighbors=[a[i-1],a[i+1]]
  if(neighbors.some(m=>!m||Math.hypot(m.x-b.x,m.y-b.y)>8||m.size<b.size*.65||m.size>b.size*(b.edge===undefined?1:1.43)))continue
  const s=(2*b.size+a[i-1].size+a[i+1].size)/4*(1+.65*(b.edge||0))
  if(s>score){score=s;best=i}
 }
 return best
}
// Compare complete time series. Never let adjacent-frame checks cross a crop boundary.
function preferCentered(primary,alternate,single,selected){
 if(!alternate.length||primary.length!==alternate.length)return false
 if(single)return !primary[0][selected]&&!!alternate[0][selected]
 if(jointPeak(primary)>=0)return false
 if(jointPeak(alternate)>=0)return true
 const count=series=>['la','ra'].filter(k=>peakArea(series,k)>=0).length
 return count(alternate)>count(primary)
}
async function analyzePlane(single){
 const plax=plane==='plax'
 if(busy||rvSaving||terminateJob||!url||(!plax&&!isAtrium()))return
 const id=runId,check=()=>{if(id!==runId)throw Error('Stopped')}
 const progress=(n,text)=>{
  check()
  $('autoProgress').hidden=false;$('autoProgress').value=Math.round(n)
  study.notice=Math.floor(n)+'% · '+text;$('autoStatus').textContent=study.notice
 }
 const fps=plax?15:24,origin=v.currentTime,box=frameBox(),flip=!plax&&$('flipAtria').checked
 const {start,length}=scanRange(plax?'plax':'atria')
 const T=single?1:sampleCount(plax?'plax':'atria',length,fps)
 const frames=[]
 v.pause();active='';scaling=false;study.ef=null;lock(true);render()
 try{
  if(!single&&(!Number.isFinite(v.duration)||T<(plax?30:12)))throw Error('Use a longer loop, at least '+(plax?2:1)+' seconds.')
  checkpoint(plax?'preparing PLAX':'preparing atria')
  progress(0,'Preparing model')
  const weights=plax?await rvBytes(check,f=>progress(30*f,'Checking PLAX files'),'plax'):await Promise.all([atrialBytes(),atrialBytes('atria2.bin')])
  check()
  const tmp=document.createElement('canvas');tmp.width=tmp.height=112
  // Wide screen exports can contain graphics that look like a second RV.
  // Sample both crops in one seek pass and share the same worker and weights.
  const centered={x:(v.videoWidth-v.videoHeight)/2,y:0,side:v.videoHeight}
  let compare=!plax&&study.guided&&centered.x>0
  const g=tmp.getContext('2d',{willReadFrequently:true}),data=new Uint8Array((plax?64*3:compare?2*T:T)*12544)
  if(flip){g.translate(112,0);g.scale(-1,1)}
  let motion=0,first,hot=0
  for(let i=0;i<T;i++){
   if(!single)await moveTo(start+i/fps)
   check()
   const info=plax?{}:readSector(),crop=!plax&&study.guided?info.box:box
   frames.push({crop,ruler:info.ruler,time:single?origin:start+i/fps})
   g.fillStyle='black';g.fillRect(0,0,112,112)
   g.drawImage(v,crop.x,crop.y,crop.side,crop.side,0,0,112,112)
   const rgba=g.getImageData(0,0,112,112).data,pixels=gray(rgba)
   first??=pixels
   if(hotspots(rgba).length)hot++
   for(let j=0;j<12544;j++){
    if(Math.abs(pixels[j]-first[j])>12)motion++
    if(plax){
     const off=(i*12544+j)*3
     for(let k=0;k<3;k++)data[off+k]=rgba[j*4+k]
    }else data[i*12544+j]=pixels[j]
   }
   if(info.ruler&&!info.ruler.radial)compare=false
   if(compare){
    g.drawImage(v,centered.x,0,centered.side,centered.side,0,0,112,112)
    data.set(gray(g.getImageData(0,0,112,112).data),(T+i)*12544)
   }
   progress(30+30*(i+1)/T,'Reading '+(i+1)+' / '+T)
  }
  if(!single&&motion<T*40)throw Error('Too little motion. Check for a frozen loop.')
  const glare=hot>=T*.25?'Possible glare. ':''
  checkpoint(plax?'estimating PLAX EF':'segmenting atria')
  progress(60,plax?'Running PLAX model':'Outlining atria')
  const batch=plax||compare?data:data.subarray(0,T*12544)
  const result=await job(batch,(stage,f,i,n)=>progress(60+39*f,stage==='tracking'?'Tracking borders':'Outlining '+i+' / '+n),weights,plax?'plax':'atria',T)
  check()
  if(plax){
   await moveTo(origin);check()
   study.ef=result.ef
   study.notice=glare+'Single model · '+T+' frames'+(T<64?' with black padding':'')+'. Review view and motion. Unvalidated on phone captures.'
   return
  }
  const alternate=compare?result.masks.splice(T):[]
  // Never select a contour inferred in the padded part of a camera frame.
  result.masks.forEach((m,i)=>{
   const {crop}=frames[i]
   for(const k of ['la','ra'])if(m[k]?.points.some(p=>!inside(mapAtrialPoint(p,crop,flip))))m[k]=null
  })
  const useCenter=preferCentered(result.masks,alternate,single,chamber)
  if(useCenter){
   result.masks=alternate
   frames.forEach(frame=>{frame.crop=centered})
  }
  const next={},scans={},notes=[]
  for(const k of single?[chamber]:['la','ra']){
   const label=k.toUpperCase()
   const keep=!!study[k].area?.points.length
   if(keep&&(single||study[k].scan)){notes.push(label+' preserved.');continue}
   const scan=atrialScan(result.masks,frames,k,flip,fps)
   const viable=result.masks.map((m,i)=>scan.samples[i]?m:{})
   const i=atrialPhase(scan,viable,k)
   if(!scan.samples[i]){notes.push(label+' unavailable. Try This frame or trace manually.');continue}
   if(!single)scans[k]=scan
   if(keep){notes.push(label+' outline kept. Track available.');continue}
   await moveTo(scan.samples[i].time);check()
   next[k]=atrialDraft(scan.samples[i])
   notes.push(label+' draft at '+next[k].time.toFixed(2)+' s.')
  }
  const target=next[chamber]||study[chamber].area
  await moveTo(target?.time??origin);check()
  for(const k of Object.keys(next))study[k].area=next[k]
  for(const k of Object.keys(scans)){
   // A pre-existing single-frame trace remains independent of the new scan.
   if(!next[k])study[k].area.saved=true
   study[k].scan=scans[k]
  }
  if(target)active='area'
  const shared=next.la&&next.ra&&next.la.time===next.ra.time&&pairedAtrialFrame(scans.la,scans.ra)>=0
  study.notice=glare+(single?(target?.hinges?'Hinges estimated. ':'Check valve line. '):'')+(useCenter?'Center crop selected. ':'')+(shared?'Both drafts at '+next.la.time.toFixed(2)+' s. Check each valve.':notes.join(' '))
 }catch(e){if(id===runId)study.notice=e.message}
 finally{if(id===runId){checkpoint('');$('autoProgress').hidden=true;lock(false);render()}}
}

// Landmark-guided deformable contour. Every supplied landmark stays fixed.
// Search along the outward normal for a dark-to-bright step, penalizing
// displacement and abrupt changes between adjacent samples.
function guidedHelp(t){
 if(t?.auto)return 'Inspect the draft border. Drag points to adjust, tap to insert or undo to restore landmarks.'
 if(plane==='psax'&&chamber==='lv')return 'For each phase tap 4 or more points around the LV, then fit the border. Or trace 6+ points manually. Use one beat.'
 if(plane==='psax')return 'Set ED and ES in one beat. For each phase, tap 4 or more points around the cavity in order. Include both RV tips and the septal curve. Fit the border or trace manually with 6+ points.'
 if(volumeMode())return 'Set ED and ES in one beat. Tap mitral hinge, apex, opposite hinge, then fit the border. Or trace manually from hinge to hinge with 6+ points.'
 return 'Set both phases. Mark at least 4 points from tricuspid hinge around the apex to the opposite hinge, then fit the border.'
}
function fitContour(anchors,closed,volume,sample){
 const n=anchors.length,base=[],fixed=[]
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 const perimeter=anchors.reduce((s,a,i)=>s+dist(a,anchors[(i+1)%n]),0)
 const signed=anchors.reduce((s,a,i)=>{const b=anchors[(i+1)%n];return s+a.x*b.y-a.y*b.x},0)
 if(!signed||perimeter<30||anchors.some((p,i)=>dist(p,anchors[(i+1)%n])<2))return null
 const point=i=>closed?anchors[(i+n)%n]:anchors[Math.max(0,Math.min(n-1,i))]
 const steps=Math.max(2,Math.round(18/(closed?n:n-1)))
 for(let i=0;i<(closed?n:n-1);i++){
  const a=point(i-1),b=point(i),c=point(i+1),d=point(i+2)
  for(let j=0;j<steps;j++){
   const t=j/steps
   function interp(k){
    if(volume&&n===3){
     // Hinge-apex-hinge defines an oblique half ellipse with a flat base.
     const center=(anchors[0][k]+anchors[2][k])/2,angle=(i+t)*Math.PI/2
     return center+(anchors[0][k]-center)*Math.cos(angle)+(anchors[1][k]-center)*Math.sin(angle)
    }
    return b[k]+.5*t*((c[k]-a[k])+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*b[k]-a[k]-3*c[k]+d[k])))
   }
   base.push({x:interp('x'),y:interp('y')});fixed.push(!j)
  }
 }
 if(!closed){base.push(anchors.at(-1));fixed.push(true)}
 const radius=perimeter*.032,unit=radius/6
 const shifted=[],strength=[],paths=[]
 let costs
 for(let i=0;i<base.length;i++){
  const p=base[i],a=base.at(i-1),b=base[(i+1)%base.length],scale=Math.sign(signed)/dist(a,b)
  if(!Number.isFinite(scale))return null
  const dx=(b.y-a.y)*scale,dy=(a.x-b.x)*scale
  const at=d=>({x:p.x+d*dx,y:p.y+d*dy})
  const level=d=>{
   const q=at(d)
   return (sample(q.x,q.y)*2+sample(q.x+dy*unit,q.y-dx*unit)+sample(q.x-dy*unit,q.y+dx*unit))/4
  }
  const current=[],prev=[],edge=[],points=[]
  for(let j=0;j<13;j++){
   const z=j-6,d=z*unit
   const gradient=((level(d+unit)+level(d+2*unit))-(level(d-unit)+level(d-2*unit)))/2
   const gain=Number.isFinite(gradient)?Math.min(80,Math.max(0,gradient)):0
   let best=0,idx=6
   if(costs){
    best=Infinity
    for(let k=0;k<13;k++){
     const val=costs[k]+1.8*(j-k)**2
     if(val<best){best=val;idx=k}
    }
   }
   current.push(fixed[i]&&z?Infinity:best+.62*z*z-gain)
   prev.push(idx);edge.push(gain);points.push(at(d))
  }
  costs=current;paths.push(prev);strength.push(edge);shifted.push(points)
 }
 const points=[]
 const final=costs.map((v,k)=>v+(closed?1.8*(k-6)**2:0))
 let j=final.indexOf(Math.min(...final))
 let supported=0
 for(let i=base.length-1;i>=0;i--){
  points[i]=shifted[i][j]
  if(strength[i][j]>=8&&!fixed[i])supported++
  j=paths[i][j]
 }
 return supported>=.35*(points.length-n)&&measure(points,volume)?points:null
}
function fitWall(){
 const t=traces[active]
 if(!t||t.auto||busy||v.seeking||!v.paused||Math.abs(v.currentTime-t.time)>.005)return
 const tmp=document.createElement('canvas'),scale=Math.min(1,720/Math.max(c.width,c.height))
 tmp.width=Math.round(c.width*scale);tmp.height=Math.round(c.height*scale)
 const g=tmp.getContext('2d')
 g.drawImage(v,0,0,tmp.width,tmp.height)
 const pixels=gray(g.getImageData(0,0,tmp.width,tmp.height).data)
 const sample=(x,y)=>{
  const u=Math.round(x*scale),w=Math.round(y*scale)
  return u>=0&&w>=0&&u<tmp.width&&w<tmp.height?pixels[u+w*tmp.width]:NaN
 }
 const points=fitContour(t.points,plane==='psax',volumeMode(),sample)
 if(!points||!points.every(inside))t.note='Weak edge or invalid shape. Adjust landmarks or finish manually.'
 else{recordEdit(t);t.points=points;t.auto=true;t.note='Image-guided draft. Verify every edge.'}
 render()
}

// Recognize a 16-tick depth ladder with labels and longer marks at 0,5,10,15.
// A radial scale can stop one interval before the far arc. Find a regular
// line of bright dots and independently check the radius of the sector.
// The depth label must be confirmed by the operator before converting areas.
function radialRuler(px,w,h){
 const dots=[],size=Math.min(w,h)
 if(size<180||px.length!==w*h)return null
 for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){
  const i=y*w+x,v=px[i]
  if(v<108||px[i-1]>=v||px[i+1]>v||px[i-w]>=v||px[i+w]>v)continue
  // Exclude extended borders and most speckle. Subpixel centers reduce
  // sensitivity to how the video decoder resizes small markers.
  let dark=0,sx=0,sy=0,total=0
  for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
   const value=px[i+j*w+k]
   if(Math.abs(j)===3||Math.abs(k)===3){if(value<.38*v)dark++;continue}
   const weight=Math.max(0,value-.35*v)
   sx+=k*weight;sy+=j*weight;total+=weight
  }
  if(dark>=19)dots.push({x:x+.5+sx/total,y:y+.5+sy/total})
  if(dots.length>420)return null
 }
 if(dots.length<10)return null
 let best=null
 for(const a of dots){
  if(a.x<.25*w||a.x>.75*w||a.y>.35*h)continue
  for(const b of dots){
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
   if(dy<.22*size||Math.abs(dx)<dy*.55||Math.abs(dx)>dy*1.65||len<.45*size)continue
   const row=[]
   for(const p of dots){
    if(p.y<a.y||p.y>b.y)continue
    const x=p.x-a.x,y=p.y-a.y
    if(Math.abs(x*dy-y*dx)<len*Math.max(1.6,size*.005))row.push({p,d:(x*dx+y*dy)/len})
   }
   if(row.length<10)continue
   for(let n=Math.max(9,row.length-2);n<=Math.min(27,row.length+1);n++){
    const pitch=len/n
    if(pitch<8||pitch>.095*size)continue
    const fit=new Map()
    for(const {p,d} of row){
     const j=Math.round(d/pitch)
     if(Math.abs(d/pitch-j)<.12)fit.set(j,p)
    }
    if(fit.size<n-1||fit.size<10||!fit.has(1))continue
    // Fit both coordinates against the integer tick index. Ignore a
    // displaced focus symbol rather than mistaking it for an extra dot.
    let sum=0,sum2=0,x=0,y=0,ix=0,iy=0
    for(const [j,p] of fit){
     sum+=j;sum2+=j*j;x+=p.x;y+=p.y;ix+=j*p.x;iy+=j*p.y
    }
    const count=fit.size,den=count*sum2-sum*sum
    const u=(count*ix-sum*x)/den,v=(count*iy-sum*y)/den
    const start={x:(x-u*sum)/count,y:(y-v*sum)/count},step=Math.hypot(u,v)
    const at=(angle,r)=>{
     const x=Math.floor(start.x+r*Math.sin(angle)),y=Math.floor(start.y+r*Math.cos(angle))
     return x>=0&&x<w&&y>=0&&y<h?px[y*w+x]:NaN
    }
    // Require a curved tissue-to-background transition over multiple rays.
    for(const depth of [n,n+1]){
     if(start.y+depth*step>=h-2)continue
     let support=0,first=Infinity,last=-Infinity
     for(let j=-14;j<=14;j++){
      for(let delta=-.25;delta<=.31;delta+=.05){
       const r=(depth+delta)*step,t=j*.04
       if(at(t,r-2)>20&&at(t,r-3)>16&&at(t,r+1)<14&&at(t,r+3)<14&&at(t,r+5)<14){
        support++;first=Math.min(first,j);last=j;break
       }
      }
     }
     if(support<8||last-first<9)continue
     const score=count*3+support
     if(!best||score>best.score)best={a:start,b:{x:start.x+depth*u,y:start.y+depth*v},step,depth,radial:true,score}
    }
   }
  }
 }
 if(best)best.revision=scaleRevision
 return best
}

// This is a layout assumption, not OCR. Never infer physical size from anatomy.
function depthLadder(px,w,h,evidence={}){
 let best
 for(const threshold of [152,100,196]){
  const bits=new Uint8Array(w*h),queue=new Int32Array(w*h),blobs=[]
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x
   if((x<w*.24||x>w*.76)&&px[i]>=threshold)bits[i]=1
  }
  for(let i=w;i<bits.length-w;i++){
   if(!bits[i])continue
   let n=1,x0=w,x1=0,y0=h,y1=0
   queue[0]=i;bits[i]=0
   for(let j=0;j<n;j++){
    const k=queue[j],x=k%w,y=Math.floor(k/w)
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
    for(let dy=-w;dy<=w;dy+=w)for(let a=k+dy-1;a<=k+dy+1;a++)if(bits[a]){bits[a]=0;queue[n++]=a}
   }
   if(x1-x0<=w*.09&&y1-y0<=h*.06)blobs.push({x:(x0+x1+1)/2,y:(y0+y1+1)/2,w:x1-x0+1,h:y1-y0+1})
  }
  const marks=blobs.filter(b=>b.x<w*.21||b.x>w*.79)
  if(marks.length>520)continue
  for(const a of marks){
   if(a.y>h*.48||a.w<2||a.h>a.w)continue
   for(const b of marks){
    const d=(b.y-a.y)/15,dx=(b.x-a.x)/15
    if(b.y<h*.51||d<h*.026||Math.abs(dx)>d*.075||b.w<.15*d||b.w<b.h||a.w>d*.5||b.w>d*.5)continue
    let count=0,major=0,labels=0,error=0
    for(let j=0;j<=15;j++){
     const x=a.x+dx*j,y=a.y+d*j,big=j%5===0
     const t=marks.find(o=>Math.abs(y-o.y)<d*.16&&Math.abs(x-o.x)<d*.19&&o.h<d*.31&&o.w<d*(big?.48:.23)&&(!big||o.w>=d*.145))
     if(!t)continue
     error+=Math.abs(y-t.y)/d
     count++
     if(!big)continue
     major++
     if(blobs.some(o=>Math.abs(o.y-y)<.21*d&&Math.abs(o.x-x)>.4*d&&Math.abs(o.x-x)<1.32*d&&o.h>.2*d&&o.h<.72*d))labels++
    }
    if(count<14||major<3||labels<3||error/count>.085)continue
    const score=count+major+labels-error
    const candidate={a,b,step:Math.hypot(dx,d),score}
    if(best&&!compatibleScale(best,candidate)){evidence.conflict=true;return null}
    if(!best||score>best.score)best=candidate
   }
  }
 }
 return best||null
}
function sectorSquare(px,w,h,ruler){
 // Estimate the apex from texture in the upper part of the sector. The ruler,
 // if available, fixes the vertical extent independently of phone zoom.
 const portrait=h>w*1.2
 if(!portrait&&!ruler){
  const side=Math.max(Math.min(w,1.34*h),h*1.14)
  return {x:(w-side)/2-.04*w,y:-.04*h,side}
 }
 let top=ruler?.a.y??0,bottom=ruler?.b.y??h
 const energy=new Float32Array(h)
 const left=ruler&&ruler.a.x<w/2?ruler.a.x+w*.05:3
 const right=ruler&&ruler.a.x>w/2?ruler.a.x-w*.05:w-3
 const texture=i=>Math.min(75,Math.abs(px[i-3]-px[i+3])+Math.abs(px[i-w*3]-px[i+w*3]))
 if(!ruler){
  for(let y=3;y<h-3;y+=3)for(let x=3;x<w-3;x+=3)energy[y]+=texture(y*w+x)
  const bands=[]
  for(let j=0;j<40;j++){
   const band=energy.subarray(Math.floor(j*h/40),Math.floor((j+1)*h/40))
   bands.push(band.reduce((a,b)=>a+b,0)/band.length)
  }
  const peak=Math.max(...bands)
  let l=bands.indexOf(peak),r=l
  while(l>0&&bands[l-1]>peak*.29)l--
  while(r<39&&bands[r+1]>peak*.29)r++
  if(r-l<10)return {x:0,y:(h-w)/2,side:w}
  top=Math.max(0,(l-1)*h/40);bottom=(r+1)*h/40
 }
 let sx=0,total=0
 const span=bottom-top
 for(let y=Math.ceil(top+span*.07);y<top+span*.31;y+=3)for(let x=Math.ceil(left);x<right;x+=3){
  const i=y*w+x,weight=Math.max(0,texture(i)-20)*(px[i]>216?.15:1)
  sx+=x*weight;total+=weight
 }
 const cx=total?sx/total:w/2
 if(!ruler&&top<h*.16)top=0
 const side=(bottom-top)*1.16
 return {x:cx-side/2,y:top-.045*(bottom-top),side}
}

// Prefer a shared frame with a visible valve boundary on BOTH sides.
// Independent candidates remain available when one side lacks support.
function jointPeak(masks){
 let index=-1,best=0
 for(let i=1;i<masks.length-1;i++){
  let edge=1,product=1
  for(const k of ['la','ra']){
   const a=masks[i-1][k],b=masks[i][k],c=masks[i+1][k]
   if(!a||!b||!c||!Number.isFinite(b.edge)||[a,c].some(m=>m.size<.57*b.size||m.size>1.43*b.size||Math.hypot(m.x-b.x,m.y-b.y)>8)){product=0;break}
   const span=axis=>Math.max(...b.points.map(p=>p[axis]))-Math.min(...b.points.map(p=>p[axis]))
   if(span('y')>2*span('x')){product=0;break}
   edge=Math.min(edge,b.edge)
   product*=(2*b.size+a.size+c.size)/4
  }
  const score=Math.sqrt(product)*(1+.65*edge)
  if(edge>.25&&score>best){best=score;index=i}
 }
 return index
}
