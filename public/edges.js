// Local edge vs. flat patch. This is image evidence, not an anatomical label.
// Fit two intensity levels to opposite sides of the predicted point. Require
// the step to explain residual variation and persist along the boundary.
globalThis.PocketEdges=(()=>{
 function supported(a,x,y,u,v){
  const length=Math.hypot(u,v)
  if(!a||a.length!==12544||!Number.isFinite(length)||length<2)return false
  u/=length;v/=length
  let agree=0,total=0,squares=0,inside=0,outside=0,high=0,near=0
  for(let t=-2;t<=2;t++){
   let contrast=0
   for(const d of [-2,-1,1,2]){
    const i=Math.floor(x+u*d-v*t),j=Math.floor(y+v*d+u*t)
    if(i<0||i>111||j<0||j>111)return false
    const z=a[112*j+i]
    if(z>=248)high++
    total+=z;squares+=z*z
    if(d<0)inside+=z
    else outside+=z
    contrast+=Math.sign(d)*z
    if(Math.abs(d)===1)near+=Math.sign(d)*z
   }
   if(contrast>20)agree++
  }
  const gain=outside-inside,flat=squares-total*total/20
  return high<4&&agree>=4&&gain>=160&&near>=50&&gain*gain/20>=.35*flat
 }
 // BeatTracer stores the apex at 0, two walls at 1..20 and 40..21,
 // and a separate long-axis reference at 41. The base guide is drawn separately.
 function arc(beat,phase,cap=20){
  const depth=beat?.traceDepth?.[phase]
  if(!Number.isInteger(depth)||depth<13||depth>20)return []
  const n=Math.min(depth,cap)
  return Array.from({length:2*n+1},(_,k)=>k<=n?n-k:41-(k-n))
 }
 // Join only the ends of the validated arc. A clipped contour gets a
 // distinct guide, never an extrapolated wall or a replacement disk.
 function drawGuide(g,base,width,partial){
  if(base?.length!==2||!(width>0)||!base.every(p=>p?.length===2&&p.every(Number.isFinite)))return
  const [a,b]=base
  if(Math.hypot(b[0]-a[0],b[1]-a[1])<width)return
  g.save()
  const color=partial?'#ffca75':'#79f4df'
  g.lineCap='round'
  g.setLineDash(partial?[3*width,3*width]:[])
  g.beginPath();g.moveTo(...a);g.lineTo(...b)
  g.lineWidth=2.5*width;g.strokeStyle='#001522bd';g.stroke()
  g.lineWidth=width;g.strokeStyle=color;g.stroke()
  g.setLineDash([])
  for(const pt of base){
   g.beginPath();g.arc(...pt,width*1.7,0,2*Math.PI)
   g.fillStyle=color;g.fill();g.lineWidth=width*.65;g.strokeStyle='#052735';g.stroke()
  }
  g.restore()
 }
 function closePhase(g,beat,phase,point,width){
  const ids=arc(beat,phase)
  if(!ids.length)return
  drawGuide(g,[point(ids[0]),point(ids.at(-1))],width,ids.length<41)
 }
 function note(beat){
  if(!beat?.traceDepth)return 'Outline unavailable.'
  const {ED,ES}=beat.traceDepth
  if(!ED||!ES)return 'Unsafe outline omitted. Check the source frames.'
  return ED<20||ES<20?'Partial outline. Dashed amber joins the last usable points, not the valve.':''
 }
 function classify(p,image,depth=18){
  const out=Array(42).fill(null)
  for(let i=1;i<=Math.min(depth,18);i++)for(const j of [i,41-i]){
   const k=41-j
   out[j]=supported(image,p[j*2]-.5,112.5-p[j*2+1],p[j*2]-p[k*2],p[k*2+1]-p[j*2+1])
  }
  return out
 }
 function draw(ctx,marks,point,radius){
  ctx.save()
  for(let i=2;i<=18;i+=2)for(const j of [i,41-i]){
   if(marks[j]==null)continue
   const [x,y]=point(j)
   ctx.lineWidth=radius*.55
   ctx.strokeStyle='#032231'
   ctx.fillStyle=marks[j]?'#45ffe1':'#ffaf44'
   ctx.beginPath()
   if(marks[j])ctx.arc(x,y,radius,0,Math.PI*2)
   else ctx.rect(x-radius,y-radius,2*radius,2*radius)
   ctx.fill();ctx.stroke()
  }
  ctx.restore()
 }
 return {supported,classify,draw,arc,note,drawGuide,closePhase}
})()
