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
 function classify(p,image){
  const out=Array(42).fill(null)
  for(let i=1;i<=18;i++)for(const j of [i,41-i]){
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
 return {supported,classify,draw}
})()
