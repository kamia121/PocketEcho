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
// Hinge candidates are separate from the measured arc. Search for the bright
// tissue corner at each basal edge, in coordinates aligned with the LV axis.
// Bias toward the last supported landmark, but require new image evidence.
function mitralHinges(p,image,previous){
 const dx=p[82]-p[0],dy=p[83]-p[1],L=Math.hypot(dx,dy)
 if(!(L>=16&&dy<0)||!image)return [null,null]
 return [0,1].map(side=>{
  const sign=side?-1:1,prior=previous?.[side]
  const radius=k=>{
   const i=2*(side?41-k:k)
   return sign*((p[i]-p[0])*dy-(p[i+1]-p[1])*dx)/L
  }
  const r=motionMedian([15,16,17].map(radius))
  if(!(r>=3&&r<L*.55))return null
  const at=(t,w)=>[p[0]+dx*t+sign*dy*w/L,p[1]+dy*t-sign*dx*w/L]
  let best=null,high=0
  for(let j=-5;j<=3;j++)for(let k=-3;k<=2;k++){
   const t=.99+.02*j,w=r+k
   if(w<.65*r||w>1.32*r)continue
   const point=at(t,w)
   const pixel=(a,b)=>{
    const [x,y]=at(t+a/L,w+b)
    const u=Math.round(x-1),v=Math.round(112-y)
    return u>=0&&u<112&&v>=0&&v<112?image[v*112+u]:NaN
   }
   const tissue=(pixel(0,0)+pixel(0,1)+pixel(-1,1))/3
   const inside=(pixel(-2,-2)+pixel(-1,-2)+pixel(-3,-2))/3
   const below=(pixel(2,-1)+pixel(2,0)+pixel(3,0))/3
   const edge=tissue-inside,corner=tissue-below
   if(!(edge>12&&corner>5))continue
   const distance=prior?Math.hypot((t-prior.t)*L,w-prior.w*L):0
   const score=.6*Math.min(edge,75)+.4*Math.min(corner,75)-3*Math.abs(k)-100*Math.abs(t-.98)-3*distance
   if(score>high){high=score;best={point,t,w:w/L}}
  }
  return high>=9?best:null
 })
}
function drawHinges(points,g,size){
 for(const xy of points||[])if(xy){
  g.beginPath();g.arc(...xy,3.2*size,0,2*Math.PI)
  g.fillStyle='#fff';g.fill();g.strokeStyle='#12323f';g.lineWidth=1.2*size;g.stroke()
 }
}
function apicalLimits(p,depth,image,hinges){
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
 const sample=(t,w)=>{
  const x=Math.round(p[0]+dx*t+dy*w-1),y=Math.round(112-p[1]-dy*t+dx*w)
  return x>=0&&x<112&&y>=0&&y<112?image[112*y+x]:NaN
 }
 if(image?.length===12544){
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
 // A modest taper can resemble a turn onto a leaflet. Require an edge
 // through the turn and continuing toward this side's current hinge.
 // Probe along the axis at pixel spacing, never adding points to the arc.
 const supported=(side,prev,radius,t,d)=>{
  const hinge=hinges?.[side]
  if(!hinge||image?.length!==12544||!Number.isFinite(hinge.t))return false
  if(!(Math.abs(hinge.w-d)*length<=2))return false
  const sign=side?-1:1,px=sign/length
  const steps=Math.ceil((hinge.t-prev)*length)
  for(let j=0;j<steps;j++){
   const z=prev+j/length
   const w=sign*(z<t?radius+(d-radius)*(z-prev)/(t-prev):d)
   const inside=sample(z,w-1.5*px)
   if(!(Math.min(sample(z,w+1.5*px),sample(z,w+3*px))-inside>12))return false
  }
  return true
 }
 const ends=[]
 for(let side=0;side<2;side++){
  let limit=0,prev=0,radius=0,taper=false
  for(let i=1;i<=Math.min(depth,18);i++){
   const [t,w]=coord(i,side),d=Math.abs(w)
   if(!Number.isFinite(t+d)||w*(side?-1:1)<=0)return null
   const bound=Math.min(.90,plane?plane.level+plane.slope*w-.045:1,hinges?.[side]?hinges[side].t-.04:1)
   if(t>bound+1e-6)break
   if(i>=13){
    const inward=radius-d
    // A point that turns along the annulus can still pass a step-length check.
    if(t<prev-.012||d<.55*Math.abs(side?right:left)||t-prev>.105)break
    if(inward>Math.max(.024,.76*(t-prev))){
     if(taper||i<16||inward>Math.min(.055,t-prev))break
     taper=true
    }
    if(taper&&(t<=prev||!supported(side,prev,radius,t,d)))break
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
 const partial=[]
 const series=a4Names.map((_,i)=>{
  // Use the same chord levels at every measured time. If a fourth basal
  // level is missing at a phase or frequently absent, use the inner three.
  const supports=(j,k)=>scan.frames[j]?.profile?.widths[i].some(([level])=>level===k)
  let last=17
  if(i>=4&&(!supports(ed,17)||!supports(es,17)||
    scan.frames.slice(ed,es+1).filter((_,j)=>supports(ed+j,17)).length<Math.ceil(.75*(es-ed+1))))last=16
  partial[i]=last===16
  const row=new Map(base.widths[i].filter(([k])=>k<=last))
  const curve=[]
  for(let j=ed;j<=es;j++){
   const current=scan.frames[j]?.profile,delta=[]
   if(current&&current.length/base.length>.5&&current.length/base.length<1.35){
    for(const [k,value] of current.widths[i])if(row.has(k))delta.push(100*(row.get(k)-value)/base.length)
   }
   const m=motionMedian(delta)
   const consistent=m!==null&&delta.filter(x=>Math.abs(x-m)<=8).length>=(i>=4?last-13:5)
   curve.push(consistent?m:null)
  }
  return screenMotion(curve)
 })
 return {series,partial,ed,es,ids:apicalIds,names:a4Names,unit:'ED long-axis length'}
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
 renderMap()
 const m=track?.motion
 $('motionPanel').hidden=!track?.on||!track.count
 if(!track)return
 const sax=track.sax,review=track.review
 const peers=motionPeers(track),compare=$('compareMotion')
 compare.hidden=!peers.length
 compare.textContent=track.compare&&peers.length?'Show selected beat only':'Compare '+(peers.length+1)+' beats'
 compare.setAttribute?.('aria-pressed',String(!!(track.compare&&peers.length)))
 $('toggleHinges').hidden=!!sax
 $('toggleHinges').textContent=track.hinges?'Hide hinges':'Show hinges'
 $('toggleHinges').setAttribute?.('aria-pressed',String(!!track.hinges))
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
 if(m.partial?.some((v,i)=>v&&m.series[i].at(-1)!==null))$('motionKey').textContent+=' * Partial base, 3 of 4 levels.'
 if(!sax&&track.hinges)$('motionKey').textContent+=' White dots mark estimated hinges when visible.'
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
  $('reading'+i).textContent=missing?'No value':(val>=.05?'+':'')+(Math.abs(val)<.05?0:val).toFixed(1)+'%'+(m.partial?.[i]?'*':'')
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
// Close comparable portions of the two walls. Shorter visible ends can
// change the enclosed area, so use the same index limits across the window.
function compareCavity(history,current){
 if(!current?.path||!current.ends||!history.length)return null
 const frames=[...history,current]
 const left=Math.min(...frames.map(f=>f.ends[0]))
 const right=Math.min(...frames.map(f=>f.ends[1]))
 if(left<15||right<15)return null
 const polygon=f=>f.path.slice(f.ends[0]-left,f.ends[0]+right+1)
 const areas=frames.map(f=>measure(polygon(f).map(([x,y])=>({x,y})),false))
 if(!areas.every(a=>a>0&&Number.isFinite(a)))return null
 const path=polygon(current)
 return {base:[path[0],path.at(-1)],area:areas.at(-1),largest:Math.max(...areas),first:areas[0]}
}
// Measured area retains its original matched levels. When there is no
// area comparison, close the visible arc only if the polygon is simple.
function wallBase(frame,matched){
 if(matched)return matched
 if(!frame?.path||!frame.ends||Math.min(...frame.ends)<13)return null
 if(!measure(frame.path.map(([x,y])=>({x,y})),false))return null
 return [frame.path[0],frame.path.at(-1)]
}
function drawBase(g,frame,matched,scaleX,scaleY,width){
 const base=wallBase(frame,matched)
 if(!base)return
 const scaled=base.map(([x,y])=>[x*scaleX,y*scaleY])
 PocketEdges.drawGuide(g,scaled,width,frame.partial||Math.min(...frame.ends)<17)
}
function areaReadout(){
 let current=null,peak=0,at=-Infinity,last=-Infinity
 function reset(){current=null;peak=0;at=last=-Infinity}
 function update(value,time){
  if(time<=last||time-last>400)reset()
  last=time
  peak=Math.max(peak,value)
  if(current===null||time-at>=500){
   current=peak;peak=0;at=time
  }
  return current
 }
 return {reset,update}
}
function liveCavity(){
 let recent=[]
 function reset(){recent=[]}
 function add(result,t){
  const last=recent.at(-1)
  if(!result?.path||Math.min(...result.ends)<15){reset();return null}
  if(last&&(t<=last.t||t-last.t>400))reset()
  recent=recent.filter(f=>t-f.t<=1500)
  const enough=recent.length>=2&&t-recent[0].t>=200
  const area=enough?compareCavity(recent,result):null
  recent.push({t,path:result.path,ends:result.ends})
  if(!area)return null
  return {base:area.base,percent:100*(1-area.area/area.largest)}
 }
 return {add,reset}
}
// Live A4C walls. Compare each segment at the largest and smallest cavity of
// the last 2.5 seconds, on one fixed scale, so a globally weak LV shows little
// movement everywhere. Not a wall motion score and no normal cutoff.
const wallBands=[[1,7],[8,13],[14,17]]
// Steepest dark-to-bright step across the border, per segment. Haze brightens
// gradually, so a trace that follows it scores far below a wall in clear view.
function wallEdge(p,image){
 return a4Names.map((_,s)=>{
  const [from,to]=wallBands[s>>1],steps=[]
  for(let k=from;k<=to;k++){
   const i=2*(s%2?41-k:k),o=82-i
   const dx=p[i]-p[o],dy=p[i+1]-p[o+1],n=Math.hypot(dx,dy)
   const at=r=>{
    const x=Math.round(p[i]-1+dx*r/n),y=Math.round(112-p[i+1]-dy*r/n)
    return x>=0&&x<112&&y>=0&&y<112?image[y*112+x]:NaN
   }
   let best=0
   for(let r=-3;r<=3;r++){
    const step=(at(r+1)+at(r+2)-at(r-1)-at(r-2))/2
    if(step>best)best=step
   }
   steps.push(best)
  }
  return motionMedian(steps)
 })
}
// Hand movement shifts the whole picture. Follow it from the sector edges, labels
// and far tissue, leaving out the LV, so it is not read as wall movement.
function pictureShift(ref,image,from=[0,0]){
 let [u,v]=from
 for(let n=0;n<8;n++){
  let a=0,b=0,c=0,e=0,f=0
  for(let y=6;y<106;y+=2)for(let x=6;x<106;x+=2){
   if(x>26&&x<88&&y>20&&y<92)continue
   const X=x+u,Y=y+v,i=Math.floor(X),j=Math.floor(Y)
   if(i<1||j<1||i>109||j>109)continue
   const k=112*j+i,fx=X-i,fy=Y-j
   const at=m=>(1-fy)*((1-fx)*image[m]+fx*image[m+1])+fy*((1-fx)*image[m+112]+fx*image[m+113])
   const gx=(at(k+1)-at(k-1))/2,gy=(at(k+112)-at(k-112))/2,d=ref[112*y+x]-at(k)
   const w=1/(1+Math.abs(d)/20)
   a+=w*gx*gx;b+=w*gx*gy;c+=w*gy*gy;e+=w*gx*d;f+=w*gy*d
  }
  const det=a*c-b*b
  if(!(det>1e4)||det<.02*a*c)return null
  const du=(c*e-b*f)/det,dv=(a*f-b*e)/det
  u+=du;v+=dv
  if(Math.hypot(u-from[0],v-from[1])>8)return null
  if(Math.hypot(du,dv)<.03)break
 }
 return [u,v]
}
function wallMovement(samples){
 const none=Array(6).fill(null),n=samples.length
 if(n<8||samples[n-1].t-samples[0].t<900)return none
 // One fixed axis for the whole window. An axis that follows each frame splits
 // the movement of one wall between both and hides a regional difference.
 const mid=i=>motionMedian(samples.map(s=>s.points[i]))
 const ax=mid(0),ay=mid(1),dx=mid(82)-ax,dy=mid(83)-ay,L=Math.hypot(dx,dy)
 if(!(L>=10)||dy>=0)return none
 const depth=(s,i,k)=>{
  if(k>s.ends[i%2])return null
  const j=2*(i%2?41-k:k)
  return 100*((s.points[j+1]-ay)*dx-(s.points[j]-ax)*dy)*(i%2?1:-1)/(L*L)
 }
 const rows=a4Names.map((_,i)=>{
  const [from,to]=wallBands[i>>1],levels=[]
  for(let k=from;k<=to;k++)if(samples.filter(s=>s.ends[i%2]>=k).length>=.7*n)levels.push(k)
  if(levels.length<3)return null
  return samples.map(s=>s.ends[i%2]>=levels.at(-1)?motionMedian(levels.map(k=>depth(s,i,k))):null)
 })
 // Time every wall by the whole cavity. Picking each wall's own extremes would
 // turn tracing noise into movement and hide a wall that moves outward.
 const size=samples.map(s=>{
  let sum=0
  for(let i=0;i<4;i++)for(let k=i<2?3:8;k<=(i<2?7:12);k++)sum+=depth(s,i,k)
  return sum
 })
 const near=(row,j,span)=>motionMedian(samples.flatMap((s,k)=>Math.abs(s.t-samples[j].t)<=span&&row[k]!==null?[row[k]]:[]))
 const smooth=samples.map((_,j)=>near(size,j,110))
 let ed=-1,es=-1
 smooth.forEach((x,j)=>{if(x>(smooth[ed]??-Infinity))ed=j;if(x<(smooth[es]??Infinity))es=j})
 if(ed<0||es<0||Math.abs(samples[ed].t-samples[es].t)<120)return none
 // The wall must be in view at both ends of the movement, not only on average.
 const edge=a4Names.map((_,i)=>{const row=samples.map(s=>s.edge[i]);return Math.min(near(row,ed,250),near(row,es,250))})
 const clear=Math.max(12,.6*Math.max(...edge))
 return rows.map((row,i)=>{
  if(!row||edge[i]<clear)return null
  const a=near(row,ed,110),b=near(row,es,110)
  if(!Number.isFinite(a)||!Number.isFinite(b))return null
  // Haze over one wall also shifts the timing. Without both mid walls in view,
  // outward cannot be told from mistimed, so call it no inward movement.
  return Math.min(edge[2],edge[3])<clear?Math.max(0,a-b):a-b
 })
}
function liveWalls(){
 let samples=[],recent=[],shown=null,at=-Infinity,key=null,offset=[0,0]
 function reset(){samples=[];recent=[];shown=null;at=-Infinity;key=null;offset=[0,0]}
 function add(p,ends,image,t){
  const last=samples.at(-1)
  if(last&&(t<=last.t||t-last.t>700))reset()
  const moved=key?pictureShift(key,image,offset):[0,0]
  // A tilt, zoom or large jump cannot be corrected. Start over.
  if(!moved){reset();return null}
  key||=image;offset=moved
  samples=samples.filter(s=>t-s.t<=2500)
  samples.push({t,ends,points:Array.from(p,(v,i)=>i%2?v+moved[1]:v-moved[0]),edge:wallEdge(p,image)})
  if(t-at>=500){
   recent=[...recent,wallMovement(samples)].slice(-3);at=t
   // One odd half second must not flash a wall as moving outward.
   shown=recent.at(-1).map((x,i)=>x===null?null:motionMedian(recent.map(r=>r[i]).filter(Number.isFinite)))
  }
  return shown
 }
 return {add,reset}
}
// Percent of LV length. Gray means not seen well enough, never "not moving".
const wallColors={gray:'#9fb0b8',out:'#ff5fd2',scale:[[0,[255,122,61]],[5,[255,222,107]],[10,[62,226,255]]]}
function wallColor(x){
 if(x===null||!Number.isFinite(x))return wallColors.gray
 if(x<-2)return wallColors.out
 const stops=wallColors.scale,v=Math.max(0,Math.min(10,x)),j=v<5?0:1
 const [a,p]=stops[j],[b,q]=stops[j+1],f=(v-a)/(b-a)
 return 'rgb('+p.map((c,i)=>Math.round(c+(q[i]-c)*f)).join(',')+')'
}
function drawWalls(g,result,values,sx,sy,width){
 apicalPieces(result.path,result.ends).forEach((piece,i)=>{
  // Leave a gap where no wall is clear. A line there would look like one.
  if(!piece||values[i]===null)return
  g.strokeStyle=wallColor(values[i]);g.lineWidth=width
  g.beginPath()
  for(const [x,y] of piece)g.lineTo(x*sx,y*sy)
  g.stroke()
 })
}
function motionForSample(scan,j){
 const matches=m=>m&&j>=m.ed&&j<=m.es
 if(matches(scan.motion))return scan.motion
 return scan.sax?null:scan.pairs?.find(matches)||null
}
function paintSegments(frame,j,k){
 const m=viewer.wide?motionForSample(track,j):track.motion
 if(!frame.pieces||!m||j<m.ed||j>m.es||(!viewer.wide&&!$('motionPanel').open))return false
 frame.pieces.forEach((piece,i)=>{
  if(!piece)return
  const valid=m.series[i][j-m.ed]!==null
  const selected=track.selected===i,dim=track.selected!==null&&!selected
  ctx.globalAlpha=dim ? .24 : 1
  ctx.strokeStyle=valid||!track.sax?motionColors[i]:'#adbac1'
  ctx.lineWidth=k*(selected?3.5:2.2)
  ctx.setLineDash(valid?[]:[3*k,4*k])
  ctx.beginPath()
  for(const [x,y] of piece)ctx.lineTo(x,y)
  ctx.stroke()
  // Match moving arcs to the full-screen segment legend.
  if((v.paused||viewer.wide&&viewer.readings!==false)&&!dim){
   const [x,y]=piece[Math.floor(piece.length/2)]
   const [cx,cy]=frame.center
   const len=Math.hypot(x-cx,y-cy)||1
   const radius=viewer.wide?11:8
   const u=Math.max((radius+2)*k,Math.min(c.width-(radius+2)*k,x+(radius+6)*k*(x-cx)/len))
   const w=Math.max((radius+2)*k,Math.min(c.height-(radius+2)*k,y+(radius+6)*k*(y-cy)/len))
   ctx.fillStyle='#092432';ctx.beginPath();ctx.arc(u,w,radius*k,0,2*Math.PI);ctx.fill()
   ctx.fillStyle=valid?motionColors[i]:'#dee5ea';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='bold '+((radius+2)*k)+'px sans-serif'
   ctx.fillText(String(m.ids[track.flip?(i^1):i]),u,w)
  }
 })
 return true
}
function motionTime(j){return track.start+j*track.step}
// Study map stores only a snapshot of each selected view's ES values in RAM.
// New sources clear all snapshots unless explicitly added to the same study.
const ringNames=['Anterior','Anteroseptal','Inferoseptal','Inferior','Inferolateral','Anterolateral']
function segmentName(id){
 if(id===17)return 'Apical cap'
 if(id>12)return 'Apical '+apexNames[id-13].toLowerCase()
 return (id<=6?'Basal ':'Mid ')+ringNames[(id-1)%6].toLowerCase()
}
function segmentAt(x,y){
 const rho=Math.hypot(x,y)
 if(rho>148)return 0
 if(rho<28)return 17
 const n=rho<68?4:6,start=n===4?13:rho<108?7:1
 return start+(Math.round(Math.atan2(-x,-y)*n/(2*Math.PI))+n)%n
}
function mapEntry(scan){
 if(!scan?.on||!scan.motion||(!scan.sax&&!scan.included?.[scan.review]))return null
 const m=scan.motion,values={}
 m.series.forEach((curve,i)=>{
  const value=curve.at(-1)
  if(!Number.isFinite(value))return
  const id=m.ids[scan.flip?i^1:i]
  values[id]={value,partial:!!m.partial?.[i]}
 })
 const view=scan.sax?scan.level+' SAX':'A4C'
 return {view,values,warning:!!(scan.glare||scan.red)}
}
let keptViews={},mapId=6
function clearStudyMap(){
 keptViews={};mapId=6
 $('segmentMap').open=false;$('segmentMap').hidden=true
 $('mapFile').value=''
}
function renderMap(){
 const current=mapEntry(track),views={...keptViews}
 if(current)views[current.view]=current
 const entries=Object.values(views)
 $('segmentMap').hidden=!entries.length
 if(!entries.length)return
 const data=Array.from({length:18},()=>[])
 for(const e of entries)for(const [id,r] of Object.entries(e.values))data[id].push({...r,view:e.view,warning:e.warning})
 const count=data.filter(a=>a.length).length
 $('mapCount').textContent=count+' / 16'
 $('mapFile').disabled=busy||!count
 $('mapClear').hidden=!Object.keys(keptViews).length
 $('mapViews').textContent=entries.map(e=>e.view+(e===current?' (current)':'')+(e.warning?' · check borders':'')).join('  /  ')
 $('mapChoice').value=String(mapId)
 $('mapResult').textContent=mapId===17?'Cap excluded from motion review.':
  data[mapId].map(r=>r.view+' '+(r.value>0?'+':'')+r.value.toFixed(1)+'%'+(r.partial?' (partial)':'')+(r.warning?' · check':'')).join('  /  ')||'No supported value in these views.'
 if(!$('segmentMap').open)return
 const g=$('bullseye').getContext?.('2d')
 if(!g)return
 g.setTransform(2,0,0,2,320,320)
 g.clearRect(-160,-160,320,320)
 for(let id=1;id<=17;id++){
  const ring=id<=6?0:id<=12?1:id<=16?2:3
  const n=[6,6,4,1][ring],radius=[148,108,68,28][ring]
  const a=-Math.PI/2-(id-[1,7,13,17][ring])*Math.PI*2/n
  const inner=ring===3?0:radius-40
  const items=data[id],color=items.length>1?'#574986':items[0]?.view==='A4C'?'#006d63':items.length?'#235981':'#e6edef'
  g.beginPath();g.arc(0,0,radius,a-Math.PI/n,a+Math.PI/n)
  if(inner)g.arc(0,0,inner,a+Math.PI/n,a-Math.PI/n,true)
  g.closePath();g.fillStyle=color;g.fill()
  g.strokeStyle=id===mapId?'#ec9b32':'white';g.lineWidth=id===mapId?5:2;g.stroke()
  g.fillStyle=items.length?'white':'#496170';g.textAlign='center';g.textBaseline='middle'
  g.font='bold 14px system-ui'
  const r=inner?radius-20:0
  g.fillText(String(id),r*Math.cos(a),r*Math.sin(a))
 }
}
function initMap(){
 const chooser=$('mapChoice')
 for(let id=1;id<=17;id++)chooser.appendChild?.(new Option(id+' '+segmentName(id),id))
 chooser.onchange=()=>{mapId=Number(chooser.value);renderMap()}
 $('segmentMap').ontoggle=renderMap
 $('bullseye').onclick=e=>{
  const box=$('bullseye').getBoundingClientRect()
  const id=segmentAt(320*(e.clientX-box.left)/box.width-160,320*(e.clientY-box.top)/box.height-160)
  if(id){mapId=id;renderMap()}
 }
 $('mapClear').onclick=()=>{keptViews={};renderMap()}
 $('mapFile').onchange=e=>{
  const file=e.target.files[0]
  if(!file||busy)return
  const current=mapEntry(track),saved={...keptViews}
  if(current)saved[current.view]=current
  load(file)
  keptViews=saved
  $('segmentMap').open=true;renderMap()
 }
}
function initMotion(){
 initMap()
 initSaxDraft()
 $('motionPanel').ontoggle=()=>{
  if(!track)return
  wallControls();render()
 }
 for(let i=0;i<6;i++)$('segment'+i).onclick=()=>{
  if(!track?.motion)return
  track.selected=track.selected===i?null:i
  mapId=track.motion.ids[track.flip?i^1:i]
  if(track.selected!==null&&track.motion.series[i].at(-1)===null||v.currentTime<motionTime(track.motion.ed)||v.currentTime>=motionTime(track.motion.es+1))seek(motionTime(track.motion.es))
  motionPanel();render()
 }
 $('toggleHinges').onclick=()=>{
  if(!track||track.sax)return
  track.hinges=!track.hinges;motionPanel();render()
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
 showSaxDraft(sax)
 $('saxSetup').hidden=!sax||!!saxDraft?.pair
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

// PSAX LV assistance is opt-in. Work on small, aspect-preserving grayscale
// frames. The ring search assumes a centered short-axis LV, not a view
// classifier. Only accepted points enter the existing manual trace editor.
const saxDirs=Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)])
function saxSample(f,x,y){
 return f.pixels[Math.round(x)+Math.round(y)*f.w]
}
function saxRing(f,seed){
 const {w,h}=f,size=Math.min(w,h),step=seed?Math.max(1,seed.r*.095):Math.max(2,size/42)
 const x0=seed?.x??w/2,y0=seed?.y??h/2,span=seed?seed.r*.21:size*.21
 const r0=seed?seed.r*.62:Math.max(12,size*.137),r1=seed?seed.r*1.32:size*.32
 let best=null
 for(let r=r0;r<=r1;r+=step*.58){
  for(let y=y0-span;y<=y0+span;y+=step)for(let x=x0-span;x<=x0+span;x+=step){
   if(Math.min(x,y,w-1-x,h-1-y)<1.4*r)continue
   let strength=0,hits=0
   for(let a=0;a<32;a+=2){
    const dx=saxDirs[a][0]*r,dy=saxDirs[a][1]*r
    const inner=(saxSample(f,x+.45*dx,y+.45*dy)+saxSample(f,x+.76*dx,y+.76*dy))/2
    const outer=(saxSample(f,x+1.08*dx,y+1.08*dy)+saxSample(f,x+1.28*dx,y+1.28*dy))/2
    const delta=outer-inner
    strength+=Math.max(-32,Math.min(60,delta))
    if(delta>=10)hits++
   }
   const score=strength/16+2*hits-(seed?8:24)*Math.hypot(x-x0,y-y0)/span-
    (seed?9*Math.abs(r/seed.r-1):0)
   if(hits>=10&&(!best||score>best.score))best={x,y,r,hits,score}
  }
 }
 return best
}
function saxOutline(f,seed){
 const ring=saxRing(f,seed)
 if(!ring)return null
 const {x,y,r}=ring
 // Follow outward transitions. Missing short arcs get a local interpolation,
 // never a whole inferred wall or a synthetic circle on a failed frame.
 const rays=saxDirs.map(([dx,dy])=>{
  const at=t=>saxSample(f,x+dx*t,y+dy*t)
  let score=0,radius=0
  for(let i=-6;i<=6;i++){
   const t=r*(1+i*.05)
   const edge=(at(t+.06*r)+at(t+.12*r)-at(t-.06*r)-at(t-.12*r))/2
   const s=Math.min(90,edge)-Math.abs(i)*3
   if(s>score){score=s;radius=t}
  }
  return score>=8?radius:0
 })
 const hits=rays.filter(Boolean).length
 if(hits<22)return null
 const radii=rays.map((d,i)=>{
  const vals=[-2,-1,0,1,2].map(j=>rays[(i+j+32)%32]).filter(Boolean)
  const m=motionMedian(vals)
  return !m?0:d&&Math.abs(d-m)<r*.18?(m+d)/2:m
 })
 if(radii.includes(0))return null
 const points=[]
 for(let i=0;i<32;i+=2){
  const a=(radii[(i+31)%32]+2*radii[i]+radii[(i+1)%32])/4
  points.push({x:x+a*saxDirs[i][0],y:y+a*saxDirs[i][1]})
 }
 const area=points.reduce((s,p,i)=>s+p.x*points[(i+1)%16].y-p.y*points[(i+1)%16].x,0)/2
 return {time:f.time,x,y,r,radii,points,area,hits}
}
// Local anatomy clues only. Look for mobile central echoes vs paired
// peripheral projections. Static lettering can also create bright echoes.
function saxFeatures(f,q){
 const {x,y,r,radii}=q
 const arcs=saxDirs.map(([dx,dy],i)=>{
  const at=a=>saxSample(f,x+dx*radii[i]*a,y+dy*radii[i]*a)
  return {inner:(at(.53)+at(.65)+at(.76))/3,wall:(at(1.08)+at(1.2))/2}
 })
 const wall=motionMedian(arcs.map(a=>a.wall))
 let bright=0,total=0
 for(let i=-.45;i<=.45;i+=.09)for(let j=-.45;j<=.45;j+=.09){
  if(i*i+j*j>.21)continue
  if(saxSample(f,x+i*r,y+j*r)>Math.max(24,wall*.65))bright++
  total++
 }
 return {wall,center:bright/total,inner:arcs.map(a=>a.inner)}
}
function saxLevelHint(features){
 const wall=motionMedian(features.map(s=>s.wall))
 if(wall<22)return ''
 const p=Array.from({length:32},(_,i)=>motionMedian(features.map(s=>s.inner[i]))/wall)
 const peaks=[]
 for(let i=0;i<32;i++){
  // Require support across adjacent directions and separated local peaks.
  if(p[i]<.60||p[i]<p[(i+31)%32]||p[i]<p[(i+1)%32])continue
  if(p[(i+31)%32]+p[(i+1)%32]>.90)peaks.push(i)
 }
 const central=features.map(f=>f.center).sort((a,b)=>a-b)
 const low=central[Math.floor(central.length*.1)],high=central[Math.floor(central.length*.9)]
 if(high>.55&&low>.3)return ''
 for(const i of peaks)for(const j of peaks){
  const span=(j-i+32)%32
  if(span<7||span>16)continue
  const gap=Array.from({length:span-1},(_,k)=>p[(i+k+1)%32])
  if(Math.min(...gap)<Math.min(p[i],p[j])*.7)return 'mid'
 }
 if(high>.16&&high-low>.10&&low<.2)return 'basal'
 // A small dark cavity alone cannot distinguish an apical slice from
 // foreshortening, dropout, zoom or a different chamber.
 return ''
}
function saxSuggest(frames){
 if(frames.length<12)return null
 const {w,h}=frames[0],pixels=new Float32Array(w*h)
 for(const f of frames){
  if(f.w!==w||f.h!==h||f.pixels.length!==pixels.length)return null
  for(let i=0;i<pixels.length;i++)pixels[i]+=f.pixels[i]/frames.length
 }
 const seed=saxRing({w,h,pixels})
 if(!seed||seed.hits<12||seed.score<43||
    Math.hypot(seed.x-w/2,seed.y-h/2)>.17*Math.min(w,h))return null
 const fits=frames.map(f=>saxOutline(f,seed))
 if(fits.filter(Boolean).length<frames.length*.70)return null
 const area=fits.map((q,i)=>{
  const a=fits[i-1],b=fits[i+1]
  return a&&q&&b?(a.area+2*q.area+b.area)/4:null
 })
 // Start from a supported trough and walk back to the preceding maximum.
 // Use one continuous contraction with visible filling on both sides.
 // Rank by edge coverage, never the largest fractional area change.
 let best=null
 for(let s=4;s<area.length-2;s++){
  if(!area[s]||!area[s-1]||!area[s+1]||area[s]>=area[s-1]||area[s]>area[s+1])continue
  let d=s-1
  while(d>1&&area[d-1]&&area[d-1]>=area[d]*.985&&fits[s].time-fits[d-1].time<=1.5)d--
  if(!area[d-1]||area[d-1]>=area[d]||!area[s+2]||s-d<3)continue
  const part=fits.slice(d-1,s+3)
  if(part.some((q,i)=>!q||i&&(q.time<=part[i-1].time||q.time-part[i-1].time>.11||
    Math.abs(Math.log(q.area/part[i-1].area))>.51||
    Math.hypot(q.x-part[i-1].x,q.y-part[i-1].y)>.34*seed.r)))continue
  // A short flicker or a pair of repeated stills can yield convincing
  // extrema. Require four distinct outlines and a sustained decline.
  const contraction=fits.slice(d,s+1)
  if(new Set(contraction.map(q=>Math.round(q.area))).size<4||
     contraction.slice(1).filter((q,i)=>q.area<.99*contraction[i].area).length<3)continue
  const ed=fits[d],es=fits[s]
  if(area[s]>.91*area[d]||es.area>.94*ed.area||es.area<ed.area*.16||
     area[s+2]<area[s]*1.04||
     Math.hypot(ed.x-es.x,ed.y-es.y)>.32*seed.r)continue
  const quality=Math.min(ed.hits,es.hits)+part.reduce((v,q)=>v+q.hits,0)/part.length
  if(quality<51||best&&best.quality>=quality)continue
  best={ed,es,quality}
 }
 if(!best)return null
 const features=fits.flatMap((q,i)=>q?[saxFeatures(frames[i],q)]:[])
 // A sweep between levels can look like contraction. If the appearance
 // switches between supported levels, request a shorter, fixed-plane clip.
 const levels=new Set()
 for(let i=0;i+16<=features.length;i+=16){
  const hint=saxLevelHint(features.slice(i,i+16))
  if(hint)levels.add(hint)
 }
 const level=saxLevelHint(features)
 if(level)levels.add(level)
 if(levels.size>1)return {mixed:true}
 return {...best,level}
}

let saxUI=null,saxDraft=null
function initSaxDraft(){
 const row=$('phases')
 if(!row.append)return
 function action(label,fn){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=fn;b.hidden=true
  row.append(b)
  return b
 }
 const note=document.createElement('small')
 note.setAttribute('role','status');note.hidden=true
 // Keep the normal manual workflow in place. Only the temporary review
 // row asks for a level. No level is preselected by the algorithm.
 const level=$('saxLevel').cloneNode(true)
 level.removeAttribute('id');level.hidden=true
 level.setAttribute('aria-label','Confirm PSAX slice level')
 level.onchange=()=>render()
 row.after(note,level)
 saxUI={note,level,run:action('Auto PSAX',startSaxDraft),
  ed:action('ED',()=>previewSax('ed')),es:action('ES',()=>previewSax('es')),
  use:action('Use pair',acceptSax),cancel:action('Cancel',()=>cancelSax(true))}
}
function saxVacant(){
 return plane==='psax'&&chamber==='lv'&&!!url&&!stream&&!scaling&&!saxMarks&&
  !traces.ed?.points.length&&!traces.es?.points.length&&!active&&!track?.sax
}
function sameSaxSource(d){
 if(!d||d.owner!==traces||url!==d.source||d.id!==runId||!saxVacant())return false
 const r=scanRange()
 return d.start===r.start&&d.end===r.end&&d.width===v.videoWidth&&d.height===v.videoHeight
}
function previewSax(key){
 const d=saxDraft
 if(busy||!sameSaxSource(d)||!d.pair)return
 d.phase=key;seek(d.pair[key].time)
}
function cancelSax(restore){
 const d=saxDraft
 if(busy||!d)return
 saxDraft=null
 if(restore&&sameSaxSource(d))seek(d.origin)
 else render()
}
function acceptSax(){
 const d=saxDraft,level=saxUI.level.value
 if(!sameSaxSource(d)||!d.pair||!d.seen.ed||!d.seen.es||!level||busy||v.seeking||!v.paused||
    Math.abs(v.currentTime-d.pair[d.phase].time)>.005)return
 // Do not mix an auto-calibrated ruler from one frame into the other.
 // Traces use native coordinates and the existing shared manual scale.
 const {ed,es}=d.pair
 if(!measure(ed.points,false)||!measure(es.points,false))return
 saxDraft=null;saxNote=''
 $('saxLevel').value=level
 traces.ed=ed;traces.es=es
 setPhase('ed')
}
function showSaxDraft(sax){
 if(!saxUI)return
 if(saxDraft&&!sameSaxSource(saxDraft))saxDraft=null
 const d=saxDraft,ui=saxUI,pair=d?.pair
 ui.run.hidden=!sax||!saxVacant()||!!pair
 ui.run.disabled=busy||v.seeking||!Number.isFinite(v.duration)||v.readyState<2
 $('ed').hidden=$('es').hidden=!!pair
 ui.level.hidden=ui.use.hidden=ui.ed.hidden=ui.es.hidden=ui.cancel.hidden=!pair
 ui.note.hidden=!d
 if(!d)return
 let message=d.message
 if(pair){
  const outline=pair[d.phase]
  const visible=v.paused&&!v.seeking&&Math.abs(v.currentTime-outline.time)<.005
  if(visible){
   ctx.save();ctx.lineWidth=2/fit().scale;ctx.strokeStyle=d.phase==='ed'?'#65dfc9':'#ffba62'
   ctx.beginPath()
   for(const p of outline.points)ctx.lineTo(p.x,p.y)
   ctx.closePath();ctx.stroke();ctx.restore()
   d.seen[d.phase]=true
  }
  for(const key of ['ed','es']){
   ui[key].classList.toggle('on',visible&&key===d.phase)
   ui[key].setAttribute('aria-pressed',String(visible&&key===d.phase))
   ui[key].disabled=busy||v.seeking
  }
  ui.use.disabled=!visible||!d.seen.ed||!d.seen.es||!ui.level.value||busy
  const hint=pair.level==='mid'?'Mid (papillary)?':pair.level==='basal'?'Basal (MV)?':'Level uncertain'
  const next=!d.seen.es?'Review ES':!d.seen.ed?'Review ED':!visible?'Return to ED or ES':
   !ui.level.value?'Confirm level':ui.level.value!==pair.level&&pair.level?'Check level override':'Check both borders'
  message='Draft · '+hint+' · '+next
 }
 if(ui.note.textContent!==message)ui.note.textContent=message
}
async function startSaxDraft(){
 if(!saxVacant()||busy||v.seeking||!Number.isFinite(v.duration)||v.readyState<2)return
 const {start,end}=scanRange()
 const d=saxDraft={source:url,owner:traces,id:runId,start,end,origin:v.currentTime,
  width:v.videoWidth,height:v.videoHeight,seen:{},message:'Checking PSAX'}
 saxUI.level.value=''
 if(end-start<.75){d.message='Select a longer range with a complete beat.';render();return}
 // Use at most four seconds at 16 Hz inside the selected range.
 const span=Math.min(end-start,4),from=Math.max(start,Math.min(d.origin,end-span))
 const canvas=document.createElement('canvas'),scale=Math.min(1,192/Math.max(d.width,d.height))
 const w=canvas.width=Math.round(d.width*scale),h=canvas.height=Math.round(d.height*scale)
 const g=canvas.getContext('2d',{willReadFrequently:true})
 const frames=[],n=Math.floor(span*16)
 v.pause();lock(true)
 try{
  for(let i=0;i<n;i++){
   const time=from+i/16
   d.message='Checking PSAX · '+Math.round(100*i/n)+'%'
   await moveTo(time)
   if(d!==saxDraft||!sameSaxSource(d))return
   if(!g||Math.abs(v.currentTime-time)>.025)throw Error()
   g.drawImage(v,0,0,w,h)
   frames.push({time,w,h,pixels:gray(g.getImageData(0,0,w,h).data)})
  }
  const result=saxSuggest(frames)
  if(!result||result.mixed){
   d.message=result?'Possible level change. Trim to one slice or trace manually.':
    'No clear LV cycle. Check the slice, change range or trace manually.'
   await moveTo(d.origin)
   return
  }
  const trace=q=>({time:q.time,points:q.points.map(p=>({x:p.x*d.width/w,y:p.y*d.height/h})),
   auto:true,undo:[],note:'PSAX draft · verify borders and timing'})
  const ed=trace(result.ed),es=trace(result.es)
  if(!ed.points.every(inside)||!es.points.every(inside)||!measure(ed.points,false)||!measure(es.points,false))throw Error()
  await moveTo(ed.time)
  if(d!==saxDraft||!sameSaxSource(d))return
  d.phase='ed';d.pair={ed,es,level:result.level}
 }catch{
  d.message='Draft unavailable. Trace manually or try another range.'
  if(d===saxDraft&&sameSaxSource(d))await moveTo(d.origin).catch(()=>{})
 }finally{
  if(d.id===runId){lock(false);render()}
 }
}
