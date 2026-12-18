// Endocardial displacement for review only. Coordinates index border samples,
// not physical tissue points. Positive values point into the cavity.
const motionColors=['#4ce3ff','#53f5b0','#ffda67','#ff997e','#ffa6ec','#b9a6ff']
const a4Names=['Apical septal','Apical lateral','Mid inferoseptal','Mid anterolateral','Basal inferoseptal','Basal anterolateral']
const saxNames=['Anteroseptal','Inferoseptal','Inferior','Inferolateral','Anterolateral','Anterior']
const apexNames=['Anterior','Septal','Inferior','Lateral']
// AHA segment IDs in on-screen order. A4C lists pairs from apex to base.
const apicalIds=[14,16,9,12,3,6]
const shortIds={basal:[2,3,4,5,6,1],mid:[8,9,10,11,12,7],apical:[13,14,15,16]}
function motionMedian(values){
 if(!values.length)return null
 const v=values.slice().sort((a,b)=>a-b)
 return (v[(v.length-1)>>1]+v[v.length>>1])/2
}
// Motion only. Never use the terminal two chords as myocardium. The
// original BeatTracer contours remain intact for the separate EF review.
function apicalLimits(p,depth,image){
 const dx=p[82]-p[0],dy=p[83]-p[1],length=Math.hypot(dx,dy)
 if(!Number.isFinite(length)||length<10||dy>=0||depth<13)return null
 const coord=(i,side)=>{
  const j=2*(side?41-i:i),x=p[j]-p[0],y=p[j+1]-p[1]
  return [(x*dx+y*dy)/(length*length),(x*dy-y*dx)/(length*length)]
 }
 const [left,right]=[0,1].map(s=>coord(14,s)[1])
 if(!(left>0&&right<0))return null
 // Search for a bright transverse ridge near the expected valve plane.
 // A ridge can shorten the visible arc, never extend it. Open leaflets
 // may have no coherent ridge, so geometric exclusions apply in all frames.
 let best=0,plane=null
 if(image?.length===12544){
  const sample=(t,w)=>{
   const x=Math.round(p[0]+dx*t+dy*w-1),y=Math.round(112-p[1]-dy*t+dx*w)
   return x>=0&&x<112&&y>=0&&y<112?image[112*y+x]:NaN
  }
  const span=(left-right)*length
  if(span>=8)for(let n=0;n<=14;n++)for(let r=-4;r<=4;r++){
   const level=.78+n*.02,slope=r*.08
   let support=0,score=0,first=0,second=0
   for(let k=0;k<11;k++){
    const w=left+(right-left)*(.12+.076*k),t=level+slope*w
    const ridge=sample(t,w)
    const contrast=ridge-.5*(sample(t-2.5/length,w)+sample(t+2.5/length,w))
    if(!Number.isFinite(contrast))continue
    if(contrast>16){support++;if(k<5)first++;if(k>5)second++}
    score+=Math.max(-15,Math.min(65,contrast))
   }
   score=score/11-25*Math.abs(level-.97)-8*Math.abs(slope)
   if(support>=7&&first>=2&&second>=2&&score>Math.max(12,best)){
    best=score;plane={level,slope}
   }
  }
 }
 const ends=[]
 for(let side=0;side<2;side++){
  let limit=0,prev=0,radius=0
  for(let i=1;i<=Math.min(depth,18);i++){
   const [t,w]=coord(i,side),d=Math.abs(w)
   if(!Number.isFinite(t+d)||w*(side?-1:1)<=0)return null
   const bound=plane?Math.min(.90,plane.level+plane.slope*w-.045):.90
   if(t>bound+1e-6)break
   if(i>=13){
    const inward=radius-d
    // A point that turns along the annulus can still pass a step-length check.
    if(t<prev-.012||d<.55*Math.abs(side?right:left)||
       inward>Math.max(.024,.76*(t-prev))||t-prev>.105)break
   }
   limit=i;prev=t;radius=d
  }
  if(limit<12)return null
  ends.push(limit)
 }
 return ends
}
function apicalProfile(p,ends){
 const x=p[82]-p[0],y=p[83]-p[1],length=Math.hypot(x,y)
 if(!(length>=10)||y>=0||!ends)return null
 const widths=[]
 for(let i=0;i<6;i++){
  const band=i>>1,start=[1,8,14][band],end=Math.min([7,13,18][band],ends[i%2])
  const row=[]
  for(let k=start;k<=end;k++){
   const j=2*(i%2?41-k:k)
   const value=((p[j+1]-p[1])*x-(p[j]-p[0])*y)*(i%2?1:-1)/length
   if(value>0&&value<length*.85)row.push([k,value])
  }
  widths.push(row)
 }
 return {length,widths}
}
function apicalPieces(path,ends){
 const n=ends[0]
 return a4Names.map((_,i)=>{
  const band=i>>1,start=[0,7,13][band],end=Math.min([7,13,18][band],ends[i%2])
  if(end<=start)return null
  return path.slice(i%2?n+start:n-end,(i%2?n+end:n-start)+1)
 })
}
function apicalMotion(scan,b){
 const ed=b.ed,es=b.es
 if(b.flag||!Number.isInteger(ed)||!Number.isInteger(es)||ed<0||es>=scan.T||es-ed<3)return null
 const base=scan.frames[ed]?.profile
 if(!base||!scan.frames[es]?.profile)return null
 const series=a4Names.map((_,i)=>{
  // Use the same four basal levels across frames, even if an extra
  // level is available for the displayed contour.
  const row=new Map(base.widths[i].filter(([k])=>k<=17))
  const curve=[]
  for(let j=ed;j<=es;j++){
   const current=scan.frames[j]?.profile,delta=[]
   if(current&&current.length/base.length>.5&&current.length/base.length<1.35){
    for(const [k,value] of current.widths[i])if(row.has(k))delta.push(100*(row.get(k)-value)/base.length)
   }
   const m=motionMedian(delta)
   const consistent=m!==null&&delta.filter(x=>Math.abs(x-m)<=8).length>=(i>=4?4:5)
   curve.push(consistent?m:null)
  }
  return screenMotion(curve)
 })
 return {series,ed,es,ids:apicalIds,names:a4Names,unit:'ED long-axis length'}
}
function screenMotion(curve){
 // Never fill missing data. Suppress summaries for unstable or sparse runs.
 const n=curve.length
 for(let j=1;j<n;j++){
  const a=curve[j-1],b=curve[j]
  if(a!==null&&b!==null&&Math.abs(b-a)>12)return Array(n).fill(null)
 }
 if(curve[0]===null||curve.at(-1)===null||curve.filter(Number.isFinite).length<Math.ceil(.75*n))return Array(n).fill(null)
 return curve
}
function saxCenter(points){
 let x=0,y=0,area=0
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],k=a.x*b.y-b.x*a.y
  area+=k;x+=(a.x+b.x)*k;y+=(a.y+b.y)*k
 }
 if(!Number.isFinite(area)||Math.abs(area)<100)throw Error('Check the LV outline.')
 return {x:x/(3*area),y:y/(3*area),radius:Math.sqrt(Math.abs(area)/(2*Math.PI))}
}
function saxAngles(level,center,marks){
 if(!['basal','mid','apical'].includes(level))throw Error('Choose the SAX level.')
 const [a,b]=marks.map(p=>{
  if(Math.hypot(p.x-center.x,p.y-center.y)<center.radius*.5)throw Error('Mark the wall farther from the LV center.')
  return Math.atan2(p.y-center.y,p.x-center.x)
 })
 const delta=Math.atan2(Math.sin(b-a),Math.cos(b-a))
 if(!(Math.abs(delta)>.36&&Math.abs(delta)<2.76))throw Error('Choose two distinct landmarks. Tap the middle of the septum second.')
 const sign=Math.sign(delta),apex=level==='apical',n=apex?4:6
 const start=apex?a-sign*Math.PI/4:a
 return {ids:shortIds[level],names:apex?apexNames:saxNames,dirs:Array.from({length:48},(_,j)=>{
  const angle=start+sign*j*Math.PI/24
  return [Math.cos(angle),Math.sin(angle)]
 }),n}
}
function saxRadii(points,center,dirs){
 return dirs.map(([dx,dy])=>{
  const hits=[]
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length]
   const u=(a.x-center.x)*dy-(a.y-center.y)*dx,w=(b.x-center.x)*dy-(b.y-center.y)*dx
   if((u>0)===(w>0))continue
   const f=u/(u-w),r=(a.x-center.x+f*(b.x-a.x))*dx+(a.y-center.y+f*(b.y-a.y))*dy
   if(r>0)hits.push(r)
  }
  if(hits.length!==1||hits[0]<center.radius*.28||hits[0]>center.radius*2)throw Error('Check the LV outline. A ray missed or crossed the border more than once.')
  return hits[0]
 })
}
function saxPlan(ed,es,level,marks){
 const a=saxCenter(ed),b=saxCenter(es),angles=saxAngles(level,a,marks)
 if(Math.hypot(a.x-b.x,a.y-b.y)>a.radius*.8||b.radius/a.radius<.32||b.radius/a.radius>1.3)throw Error('Large change in size or position. Verify the same LV slice and beat.')
 return {...angles,a,b,r0:saxRadii(ed,a,angles.dirs),r1:saxRadii(es,b,angles.dirs)}
}
// Sample a radial edge profile on each frame. The two traced phases anchor
// the search. The search center follows the line between the two centroids.
function saxEdge(plan,f,sample){
 const {a,b,dirs,r0,r1}=plan
 const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f,unit=a.radius*.035
 const rays=dirs.map(([dx,dy],j)=>{
  const prior=r0[j]+(r1[j]-r0[j])*f
  const values=[]
  for(let k=-10;k<=10;k++){
   const r=prior+k*unit,u=x+dx*r,v=y+dy*r
   values.push((sample(u,v)*2+sample(u+dy*unit*1.5,v-dx*unit*1.5)+sample(u-dy*unit*1.5,v+dx*unit*1.5))/4)
  }
  return Array.from({length:17},(_,k)=>{
   const gradient=(values[k+3]+values[k+4]-values[k]-values[k+1])/2
   return {r:prior+(k-8)*unit,gain:Number.isFinite(gradient)?Math.max(0,Math.min(65,gradient)):0}
  })
 })
 return {x,y,rays}
}
// Optimize each ray over systole, penalizing jumps in radial velocity.
// The chosen edge still has to be visible. A smooth prior alone never
// qualifies a sector for display.
function saxMotion(plan,images){
 const {a,dirs,n,names}=plan,T=images.length,N=48/n
 if(T<4)throw Error('Select a longer ED to ES interval.')
 const tracks=dirs.map((_,i)=>{
  const back=[]
  let costs=Array(17).fill(Infinity);costs[8]=0
  for(let t=1;t<T;t++){
   const prev=[]
   costs=images[t].rays[i].map(({gain,r},k)=>{
    let best=Infinity
    for(let j=0;j<17;j++){
     const cost=costs[j]+1.7*(k-j)**2
     if(cost<best){best=cost;prev[k]=j}
    }
    return r<=0||t===T-1&&k!==8?Infinity:best+.55*(k-8)**2-gain
   })
   back.push(prev)
  }
  let k=8
  const path=[]
  for(let t=T-1;t>=0;t--){
   path[t]=images[t].rays[i][k]
   if(t)k=back[t-1][k]
  }
  return path
 })
 const series=names.map(()=>[]),frames=[]
 for(let t=0;t<T;t++){
  const {x,y}=images[t]
  const pts=dirs.map(([dx,dy],i)=>{
   const r=tracks[i][t].r
   return [x+dx*r,y+dy*r]
  })
  const pieces=names.map((_,index)=>{
   const offset=index*N,delta=[]
   for(let j=0;j<N;j++){
    const i=offset+j,p=tracks[i][t]
    if(p.gain>=8||t===0||t===T-1)delta.push(100*(plan.r0[i]-p.r)/(2*a.radius))
   }
   const good=delta.length>=N*.5
   series[index].push(good?motionMedian(delta):null)
   return Array.from({length:N+1},(_,j)=>pts[(offset+j)%48])
  })
  frames.push({pieces,center:[x,y]})
 }
 const checked=series.map(screenMotion)
 const supported=checked.filter(row=>row.at(-1)!==null).length
 for(let j=0;j<T;j++){
  const f=frames[j]
  f.partial=checked.some(s=>s[j]===null)
  if(j!==0&&j!==T-1)f.pieces=f.pieces.map((p,i)=>checked[i][j]===null?null:p)
  if(f.pieces.every(p=>!p))frames[j]=null
 }
 return {frames,supported,motion:{ed:0,es:T-1,series:checked,ids:plan.ids,names,unit:'ED equivalent diameter'}}
}

// Decode at about 50 Hz, but identical camera frames must not create motion.
function saxSequence(plan,groups,T){
 const result=saxMotion(plan,groups.map(g=>g.edges))
 const index=Array.from({length:T})
 groups.forEach((g,i)=>index.fill(i,g.start,g.end))
 result.frames=index.map(i=>result.frames[i])
 result.motion.series=result.motion.series.map(curve=>index.map(i=>curve[i]))
 result.motion.es=T-1
 return result
}
// Compare only distinct intervals with a measurable common segment.
// A looped recording can still repeat the same underlying heartbeat.
function motionPeers(scan){
 const current=scan.motion
 if(scan.sax||!current||!scan.included?.[scan.review])return []
 const intervals=[current],peers=[]
 for(const [i,pair] of scan.pairs.entries()){
  if(!pair||!scan.included[i]||intervals.some(p=>pair.ed<=p.es&&pair.es>=p.ed))continue
  if(!pair.series.some((s,k)=>Number.isFinite(s.at(-1))&&Number.isFinite(current.series[k].at(-1))))continue
  intervals.push(pair);peers.push(pair)
 }
 return peers
}
function motionRange(pairs,i){
 const values=pairs.map(p=>p.series[i].at(-1)).filter(Number.isFinite)
 if(values.length<2)return values.length+' of '+pairs.length+' usable'
 return Math.min(...values).toFixed(1)+' to '+Math.max(...values).toFixed(1)+'% · '+values.length+'/'+pairs.length
}
// Every curve uses the same amplitude scale and runs from its own ED to ES.
function motionPanel(){
 const m=track?.motion
 $('motionPanel').hidden=!track?.on||!track.count
 if(!track)return
 const sax=track.sax,review=track.review
 const peers=motionPeers(track),compare=$('compareMotion')
 compare.hidden=!peers.length
 compare.textContent=track.compare&&peers.length?'Show selected beat only':'Compare '+(peers.length+1)+' beats'
 compare.setAttribute?.('aria-pressed',String(!!(track.compare&&peers.length)))
 $('cyclePair').hidden=!!sax
 $('cyclePair').disabled=!(track.total>1)
 $('cyclePair').textContent='Pair '+(review+1)+' / '+track.total
 $('rvSide').hidden=!!sax
 $('rvSide').textContent=track.flip?'RV on right':'RV on left'
 $('toED').hidden=$('toES').hidden=$('motionGrid').hidden=$('motionKey').hidden=!m
 $('motionNote').classList.toggle('caution',track.red||!m)
 $('motionNote').textContent=!m?'Pair withheld. Check the phases or select another pair.':
  (track.glare?'Possible glare. ':track.red?'Check borders. ':'')+(sax?track.level+' SAX · ':'')+'ED to ES · % of '+m.unit
 if(!m)return
 track.peers=track.compare?peers:[]
 const shown=[m,...track.peers]
 const gaps=m.series.some(row=>row.at(-1)===null)
 $('motionKey').textContent='+ inward, − outward. Tap to isolate. '+(gaps?(sax?'Dashed ends use your traces only. ':'Dashed arcs lack a measurement. '):'')+'Research only.'
 if(track.peers.length)$('motionKey').textContent='Color = selected beat. Gray = other beats aligned from ED to ES. Range = ES min to max and usable count. Loops can repeat a beat. '+$('motionKey').textContent
 m.limit=Math.max(5,...shown.flatMap(p=>p.series.flat()).filter(Number.isFinite).map(Math.abs))
 m.cursor=null
 for(let i=0;i<6;i++){
  const btn=$('segment'+i)
  btn.hidden=i>=m.names.length
  if(btn.hidden)continue
  const val=m.series[i].at(-1),missing=val===null
  btn.style?.setProperty('--line-color',motionColors[i])
  btn.classList.toggle('missing',missing)
  btn.disabled=false
  btn.setAttribute?.('aria-pressed',String(track.selected===i))
  const side=track.flip?(i^1):i
  $('segName'+i).textContent=m.ids[side]+' '+m.names[side]
  const range=$('spread'+i)
  range.hidden=!track.peers.length
  range.textContent=range.hidden?'':motionRange(shown,i)
  $('reading'+i).textContent=missing?'No trace':(val>=.05?'+':'')+(Math.abs(val)<.05?0:val).toFixed(1)+'%'
 }
 motionCursor(-1)
}
function motionCursor(j){
 const m=track?.motion
 if(!m||!$('motionPanel').open||m.cursor===j)return
 m.cursor=j
 m.series.forEach((values,i)=>{
  const g=$('curve'+i).getContext?.('2d')
  if(!g)return
  const x=(k,row)=>5+130*k/(row.length-1),y=v=>21-v*16/m.limit
  g.clearRect(0,0,140,42)
  g.strokeStyle='#89adb8';g.lineWidth=1;g.beginPath();g.moveTo(0,21);g.lineTo(140,21);g.stroke()
  function plot(row,color,width){
   g.strokeStyle=color;g.lineWidth=width;g.beginPath()
   let gap=true
   row.forEach((v,k)=>{
    if(v===null){gap=true;return}
    if(gap)g.moveTo(x(k,row),y(v));else g.lineTo(x(k,row),y(v))
    gap=false
   })
   g.stroke()
  }
  for(const peer of track.peers||[])plot(peer.series[i],'#d4e0e4b8',2)
  plot(values,motionColors[i],3)
  const k=j-m.ed
  if(Number.isFinite(values[k])){
   g.fillStyle='white';g.beginPath();g.arc(x(k,values),y(values[k]),4,0,7);g.fill()
  }
 })
}
function paintSegments(frame,j,k){
 const m=track.motion
 if(!frame.pieces||!m||j<m.ed||j>m.es||!$('motionPanel').open)return false
 frame.pieces.forEach((piece,i)=>{
  if(!piece)return
  const valid=m.series[i][j-m.ed]!==null
  const selected=track.selected===i,dim=track.selected!==null&&!selected
  ctx.globalAlpha=dim ? .24 : 1
  ctx.strokeStyle=valid?motionColors[i]:'#adbac1'
  ctx.lineWidth=k*(selected?3.5:2.2)
  ctx.setLineDash(valid?[]:[3*k,4*k])
  ctx.beginPath()
  for(const [x,y] of piece)ctx.lineTo(x,y)
  ctx.stroke()
  // Identify sectors next to the arc while paused. Keep the line itself clear.
  if(v.paused&&!dim){
   const [x,y]=piece[Math.floor(piece.length/2)]
   const [cx,cy]=frame.center
   const len=Math.hypot(x-cx,y-cy)||1
   const u=Math.max(10*k,Math.min(c.width-10*k,x+14*k*(x-cx)/len))
   const w=Math.max(10*k,Math.min(c.height-10*k,y+14*k*(y-cy)/len))
   ctx.fillStyle='#092432';ctx.beginPath();ctx.arc(u,w,8*k,0,2*Math.PI);ctx.fill()
   ctx.fillStyle=valid?motionColors[i]:'#dee5ea';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='bold '+(10*k)+'px sans-serif'
   ctx.fillText(String(m.ids[track.flip?(i^1):i]),u,w)
  }
 })
 return true
}
function motionTime(j){return track.start+j*track.step}
function initMotion(){
 $('motionPanel').ontoggle=()=>{
  if(!track)return
  wallControls();render()
 }
 for(let i=0;i<6;i++)$('segment'+i).onclick=()=>{
  if(!track?.motion)return
  track.selected=track.selected===i?null:i
  if(track.selected!==null&&track.motion.series[i].at(-1)===null||v.currentTime<motionTime(track.motion.ed)||v.currentTime>=motionTime(track.motion.es+1))seek(motionTime(track.motion.es))
  motionPanel();render()
 }
 $('compareMotion').onclick=()=>{
  if(!track?.motion||busy||!motionPeers(track).length)return
  track.compare=!track.compare;motionPanel();render()
 }
 $('cyclePair').onclick=()=>{
  if(!track||busy||track.sax)return
  v.pause()
  $('beats').value=String((track.review+1)%track.total)
  $('beats').onchange()
 }
 $('rvSide').onclick=()=>{if(track&&!track.sax){track.flip=!track.flip;motionPanel();render()}}
 for(const phase of ['ed','es'])$('to'+phase.toUpperCase()).onclick=()=>{
  if(track?.motion)seek(motionTime(track.motion[phase]))
 }
 $('saxLevel').onchange=clearSax
 $('saxStart').onclick=()=>{
  if(saxMarks){saxMarks=null;render();return}
  if(!saxReady())return
  clearSax()
  seek(traces.ed.time);saxMarks=[];render()
  $('screen').scrollIntoView?.({block:'center'})
 }
}
let saxMarks=null,saxNote=''
function saxReady(){
 return plane==='psax'&&chamber==='lv'&&$('saxLevel').value&&traces.ed&&traces.es&&
  measure(traces.ed.points,false)>=50&&measure(traces.es.points,false)>=50&&traces.es.time-traces.ed.time>=.1&&traces.es.time-traces.ed.time<=1.5
}
function clearSax(){
 saxMarks=null;saxNote=''
 if(track?.sax)clearTrack()
 $('saxBar').hidden=true
 render()
}
function saxControls(){
 const sax=plane==='psax'&&chamber==='lv'
 $('saxSetup').hidden=!sax
 if(!sax)return
 const ready=saxReady()
 $('saxStart').disabled=busy||!ready||v.seeking
 $('saxLevel').disabled=busy
 $('saxStart').textContent=saxMarks?'Cancel':track?.sax?'Reorient':'Orient & track'
 const step=saxMarks?.length?'Tap the middle of the septal wall.':$('saxLevel').value==='apical'?'Tap the middle of the anterior wall.':'Tap the anterior RV insertion.'
 $('saxHelp').textContent=saxMarks?step:saxNote||(!ready?'Trace LV at ED and ES in one beat, 0.1 to 1.5 s apart. Choose the slice level.':'Mark two landmarks at ED to orient the LV segments.')
 if(!saxMarks)return
 $('hint').hidden=false;$('hint').textContent=step
 const center=saxCenter(traces.ed.points),k=1/fit().scale
 ctx.save();ctx.lineWidth=2*k;ctx.strokeStyle='#ffdd8a';ctx.beginPath()
 for(const p of traces.ed.points)ctx.lineTo(p.x,p.y)
 ctx.closePath();ctx.stroke()
 if(saxMarks.length){
  ctx.beginPath();ctx.moveTo(center.x,center.y);ctx.lineTo(saxMarks[0].x,saxMarks[0].y);ctx.stroke()
 }
 ctx.restore()
}
async function markSax(p){
 if(!saxMarks||!saxReady()||Math.abs(v.currentTime-traces.ed.time)>.01)return
 saxMarks.push(p)
 if(saxMarks.length===1){render();return}
 const id=runId,level=$('saxLevel').value,marks=saxMarks
 saxMarks=null
 const start=traces.ed.time,duration=traces.es.time-start,T=Math.round(duration*50)+1,step=duration/(T-1)
 lock(true)
 try{
  const plan=saxPlan(traces.ed.points,traces.es.points,level,marks)
  const canvas=document.createElement('canvas'),scale=Math.min(1,720/Math.max(c.width,c.height))
  const w=canvas.width=Math.round(c.width*scale),h=canvas.height=Math.round(c.height*scale)
  const g=canvas.getContext('2d',{willReadFrequently:true})
  const groups=[],unique=new Set()
  for(let j=0;j<T;j++){
   saxNote='Tracking '+(j+1)+' / '+T
   $('saxBar').hidden=false;$('saxBar').value=Math.round(100*j/T);$('saxHelp').textContent=saxNote
   await moveTo(start+j*step)
   if(id!==runId)return
   g.drawImage(v,0,0,w,h)
   const pixels=gray(g.getImageData(0,0,w,h).data)
   const sample=(x,y)=>{
    const col=Math.round(x*scale),row=Math.round(y*scale)
    return col>=0&&col<w&&row>=0&&row<h?pixels[row*w+col]:NaN
   }
   let hash=0
   for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++)hash=(31*hash+sample(plan.a.x+a*plan.a.radius/5,plan.a.y+b*plan.a.radius/5))|0
   unique.add(hash)
   const prev=groups.at(-1)
   if(prev&&prev.hash===hash){
    prev.end=j+1
    if(j===T-1)prev.edges=saxEdge(plan,1,sample)
   }else groups.push({hash,start:j,end:j+1,edges:saxEdge(plan,j/(T-1),sample)})
  }
  if(unique.size<4)throw Error('Too few distinct frames. Try another beat.')
  const {frames,motion,supported}=saxSequence(plan,groups,T)
  const count=frames.filter(Boolean).length

  const name=level[0].toUpperCase()+level.slice(1)
  await moveTo(start)
  if(id!==runId)return
  track=study.cine={sax:true,review:0,total:1,supported,level:name,step,start,end:start+T*step,T,motion,frames,count,on:true,selected:null,loop:true,rate:1,labels:new Map([[0,'ED'],[T-1,'ES']])}
  saxNote=supported?'Check segment orientation and borders. The endpoints use your traces.':'Only your two traces can be shown. Try a clearer loop.'
  $('motionPanel').open=true
  wallControls()
 }catch(e){if(id===runId)saxNote=e.message}
 finally{if(id===runId){$('saxBar').hidden=true;lock(false);render()}}
}
