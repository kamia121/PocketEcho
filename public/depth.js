// Convert native recording coordinates to physical units only with an explicit scale.
globalThis.PocketDepth=(()=>{
 function monitorBox(w,h){
  const width=Math.min(w,h*4/3)
  return {x:(w-width)/2,y:0,w:width,h}
 }
 function vertical(top,bottom,cm,height){
  if(![top,bottom,cm,height].every(Number.isFinite)||cm<=0||cm>100||top<0||bottom>height||bottom-top<Math.max(12,height*.15))return 0
  return (bottom-top)/cm
 }
 function volume(p,scale){
  if(!(scale>0&&Number.isFinite(scale))||p?.length!==84||!p.every(n=>Number.isFinite(n)&&n>=1.5&&n<=111))return null
  const distance=(i,j)=>Math.hypot(p[i*2]-p[j*2],p[i*2+1]-p[j*2+1])/scale
  let sum=0
  for(let i=1;i<=20;i++)sum+=distance(i,41-i)**2
  return Math.PI/4*sum*distance(0,41)/20
 }
 function beats(r,scale){
  if(!r||!['green','yellow'].includes(r.grade)||!Number.isFinite(r.ef)||r.ef<=0||r.ef>=100||
     !Array.isArray(r.beats)||r.beats.length<2||r.passed!==r.beats.length||!(scale>0))return []
  return r.beats.map((beat,i)=>{
   if(!beat.drawable||beat.flag||beat.fallback||!Number.isInteger(beat.ed)||!Number.isInteger(beat.es)||
      beat.ed<0||beat.ed>=beat.es||beat.es>=r.T||!Number.isFinite(beat.ef)||beat.ef<=0||beat.ef>=100)return null
   const ed=volume(beat.pointsED,scale),es=volume(beat.pointsES,scale)
   if(!(ed>es&&es>0&&Number.isFinite(ed)))return null
   return {number:i+1,ed,es,sv:ed-es}
  })
 }
 function display(rows){
  if(!rows.some(Boolean))return 'Stroke volume withheld. Check the tracing and scale.'
  return rows.map((row,i)=>row?
    'Beat '+row.number+' · SV '+row.sv.toFixed(1)+' mL  (EDV '+row.ed.toFixed(1)+' − ESV '+row.es.toFixed(1)+')':
    'Beat '+(i+1)+' · Withheld').join('\n')
 }
 // A quality flag is a warning, not a missing model result. An empty or
 // frozen acquisition has no interpretable change in volume.
 function efText(r){
  if(!r||!Number.isFinite(r.ef)||r.ef<=0||r.ef>=100||/blank|frozen/i.test(r.reason||''))return ''
  return 'EF '+r.ef.toFixed(1)+'%'
 }
 return {monitorBox,vertical,beats,display,efText}
})()
