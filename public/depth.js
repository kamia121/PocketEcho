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
  if(!efText(r)||!Array.isArray(r.beats)||!r.beats.length||!Number.isFinite(scale)||scale<=0||
     /glare|could not be stabilized/i.test(r.reason||''))return []
  const limited=r.grade==='red'||r.beats.length<2||r.passed!==r.beats.length
  if(limited&&!r.beats.some(b=>Number.isInteger(b.nextEd)))return []
  return r.beats.map((beat,i)=>{
   if(limited&&(!Number.isInteger(beat.nextEd)||beat.nextEd>=r.T-1||beat.nextEd<=beat.es||
     beat.traceDepth?.ED!==20||beat.traceDepth?.ES!==20))return null
   if(!beat.drawable||beat.flag||beat.fallback||!Number.isInteger(beat.ed)||!Number.isInteger(beat.es)||
      beat.ed<0||beat.ed>=beat.es||beat.es>=r.T||!Number.isFinite(beat.ef)||beat.ef<=0||beat.ef>=100)return null
   const ed=volume(beat.pointsED,scale),es=volume(beat.pointsES,scale)
   if(!(ed>es&&es>0&&Number.isFinite(ed)))return null
   return {number:i+1,ed,es,sv:ed-es,limited}
  })
 }
 function display(rows){
  if(!rows.some(Boolean))return 'Stroke volume withheld. Check the tracing and scale.'
  return rows.map((row,i)=>row?
    'Beat '+row.number+(row.limited?' · Low confidence':'')+' · Estimated SV '+row.sv.toFixed(1)+' mL  (EDV '+row.ed.toFixed(1)+' − ESV '+row.es.toFixed(1)+')':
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

// Edit a copy in source coordinates. Only Apply commits a changed calibration.
PocketDepth.edit=function({source,width,height,marks=[],cm='',save}){
 if(!source||!width||!height||document.querySelector('.depthEditor[open]'))return
 const dialog=document.createElement('dialog')
 dialog.className='depthEditor'
 dialog.setAttribute('aria-label','Adjust vertical scale')
 dialog.innerHTML=`
 <div class="depthTop"><strong>Vertical scale</strong><button data-do="cancel">Cancel</button></div>
 <canvas aria-label="Drag a depth line, or tap to place the selected line"></canvas>
 <div class="depthPanel">
 <div class="depthRead" role="status"></div>
 <div><button data-do="top">Top</button><button data-do="bottom">Bottom</button><button data-do="up" aria-label="Nudge up">↑</button><button data-do="down" aria-label="Nudge down">↓</button></div>
 <div><button data-do="out" aria-label="Zoom out">−</button><button data-do="fit">Fit</button><button data-do="in" aria-label="Zoom in">+</button><button data-do="undo">Reset</button></div>
 <div><label>cm <input type="number" inputmode="decimal" placeholder="Depth" min="0.01" max="100" step="any" aria-label="Vertical distance in cm"></label><button data-do="apply">Apply</button></div>
 </div>`
 const el=s=>dialog.querySelector(s),btn=k=>el('[data-do="'+k+'"]')
 const canvas=el('canvas'),ctx=canvas.getContext('2d'),input=el('input')
 const rows=marks.slice(0,2),initial=rows.slice(),touches=new Map()
 let selected=rows.length===1?1:0,zoom=1,cx=width/2,cy=height/2,box,drag,pinch,lensX=null
 input.value=cm
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
 const valid=()=>PocketDepth.vertical(rows[0],rows[1],Number(input.value),height)
 const step=height>=400?1:.25
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ratio=Math.min(2,window.devicePixelRatio||1)
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  const k=Math.min(w/width,h/height)*zoom
  const place=(size,span,c)=>size<=span?(span-size)/2:clamp(span/2-c*k,span-size,0)
  const x=place(width*k,w,cx),y=place(height*k,h,cy)
  cx=(w/2-x)/k;cy=(h/2-y)/k;box={x,y,k,w,h}
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.fillStyle='#030e15';ctx.fillRect(0,0,w,h)
  ctx.drawImage(source,x,y,width*k,height*k)
  for(const i of [1-selected,selected]){
   if(!Number.isFinite(rows[i]))continue
   const at=y+k*rows[i]
   if(at<0||at>h)continue
   const color=i===selected?'#64f5d8':'#ffdb82'
   ctx.beginPath();ctx.moveTo(0,at);ctx.lineTo(w,at)
   ctx.strokeStyle='#001219';ctx.lineWidth=4;ctx.stroke()
   ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()
   const top=clamp(at-13,0,h-26)
   ctx.fillStyle=color;ctx.fillRect(0,top,65,26)
   ctx.fillStyle='#062331';ctx.textBaseline='middle';ctx.font='bold 13px system-ui'
   ctx.fillText(i?'Bottom':'Top',7,top+13)
  }
  // The loupe always uses the unmarked source, then draws its own crosshair.
  if(Number.isFinite(rows[selected])&&Number.isFinite(lensX)&&h>=94){
   const at=y+k*rows[selected],toRight=x+k*lensX<w/2
   const lw=Math.min(156,w*.46),lh=Math.min(105,h*.43)
   const tx=toRight?w-lw-7:7,ty=at<h/2?h-lh-7:7
   ctx.save();ctx.translate(tx,ty);ctx.beginPath();ctx.rect(0,0,lw,lh);ctx.clip()
   ctx.fillStyle='#000';ctx.fillRect(0,0,lw,lh)
   ctx.drawImage(source,lw/2-lensX*k*3,lh/2-rows[selected]*k*3,width*k*3,height*k*3)
   ctx.strokeStyle='#5fffe2';ctx.lineWidth=1.5;ctx.beginPath()
   ctx.moveTo(0,lh/2);ctx.lineTo(lw,lh/2);ctx.moveTo(lw/2,lh/2-8);ctx.lineTo(lw/2,lh/2+8);ctx.stroke()
   ctx.strokeRect(1,1,lw-2,lh-2)
   ctx.fillStyle='#051e2b';ctx.fillRect(2,2,32,18);ctx.fillStyle='white';ctx.font='bold 12px system-ui';ctx.fillText('3×',8,12)
   ctx.restore()
  }
  btn('top').setAttribute('aria-pressed',String(selected===0))
  btn('bottom').setAttribute('aria-pressed',String(selected===1))
  btn('apply').disabled=!valid()
  btn('out').disabled=zoom<=1;btn('in').disabled=zoom>=8
  btn('up').disabled=btn('down').disabled=!Number.isFinite(rows[selected])
  const name=selected?'Bottom':'Top'
  el('.depthRead').textContent=!Number.isFinite(rows[selected])?'Tap the '+name.toLowerCase()+' of the measured span.':
   rows.length<2?'Place the other line.':!valid()?'Check the marks and enter their distance in cm.':
   name+' · '+rows[selected].toFixed(1)+' px · '+(rows[1]-rows[0]).toFixed(1)+' px apart · '+zoom.toFixed(1)+'×'
 }
 function shift(y){
  if(!Number.isFinite(y))return
  const min=selected===1&&Number.isFinite(rows[0])?rows[0]+step:0
  const max=selected===0&&Number.isFinite(rows[1])?rows[1]-step:height
  if(max>=min)rows[selected]=clamp(y,min,max)
 }
 function choose(i){
  selected=i
  if(!Number.isFinite(lensX))lensX=cx
  if(Number.isFinite(rows[i]))cy=rows[i]
  draw()
 }
 const pointer=e=>{const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}}
 const distance=()=>{const [a,b]=touches.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}}
 function cancelGesture(){
  if(drag&&!drag.pan){rows.length=0;rows.push(...drag.before);selected=drag.old}
  drag=pinch=null;touches.clear()
 }
 canvas.onpointerdown=e=>{
  if(!box||e.button>0||touches.size>=2)return
  e.preventDefault()
  const p=pointer(e)
  touches.set(e.pointerId,p);canvas.setPointerCapture(e.pointerId)
  if(touches.size===2){
   if(drag&&!drag.pan){rows.length=0;rows.push(...drag.before);selected=drag.old}
   drag=null
   const d=distance()
   pinch={x:(d.x-box.x)/box.k,y:(d.y-box.y)/box.k,d:d.d,zoom}
   draw();return
  }
  const y=(p.y-box.y)/box.k
  const dist=rows.map(r=>Math.abs((r-y)*box.k))
  const hit=dist[0]<=23&&!(dist[1]<dist[0])?0:dist[1]<=23?1:-1
  const pan=hit<0&&zoom>1&&Number.isFinite(rows[selected])
  if(!pan&&hit<0&&(y<0||y>height)){touches.clear();return}
  drag={before:rows.slice(),old:selected,p,cx,cy,pan,offset:0,placing:hit<0&&!pan&&!Number.isFinite(rows[selected])}
  if(!pan)lensX=clamp((p.x-box.x)/box.k,0,width)
  if(hit>=0){selected=hit;drag.offset=rows[hit]-y}
  else if(!pan)shift(y)
  draw()
 }
 canvas.onpointermove=e=>{
  if(!touches.has(e.pointerId))return
  const p=pointer(e)
  touches.set(e.pointerId,p)
  if(pinch&&touches.size===2){
   const d=distance()
   zoom=clamp(pinch.zoom*d.d/pinch.d,1,8)
   const k=zoom*Math.min(box.w/width,box.h/height)
   cx=pinch.x+(box.w/2-d.x)/k;cy=pinch.y+(box.h/2-d.y)/k
  }else if(drag?.pan){
   cx=drag.cx-(p.x-drag.p.x)/box.k;cy=drag.cy-(p.y-drag.p.y)/box.k
  }else if(drag){lensX=clamp((p.x-box.x)/box.k,0,width);shift((p.y-box.y)/box.k+drag.offset)}
  draw()
 }
 canvas.onpointerup=e=>{
  if(!touches.delete(e.pointerId))return
  if(drag?.placing&&!Number.isFinite(rows[1-selected])){selected=1-selected;zoom=1}
  drag=pinch=null;draw()
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(touches.has(e.pointerId)){cancelGesture();draw()}}
 btn('top').onclick=()=>choose(0);btn('bottom').onclick=()=>choose(1)
 for(const [key,delta] of [['up',-step],['down',step]])btn(key).onclick=()=>{shift(rows[selected]+delta);draw()}
 for(const [key,factor] of [['out',.6666667],['in',1.5]])btn(key).onclick=()=>{
  zoom=clamp(zoom*factor,1,8)
  choose(selected)
 }
 btn('fit').onclick=()=>{zoom=1;draw()}
 btn('undo').onclick=()=>{rows.length=0;rows.push(...initial);input.value=cm;zoom=1;choose(rows.length===1?1:0)}
 btn('cancel').onclick=()=>dialog.close()
 btn('apply').onclick=()=>{if(valid()){dialog.close();save(rows.slice(),Number(input.value))}}
 input.oninput=draw
 dialog.addEventListener('keydown',e=>e.stopPropagation())
 const observer=new ResizeObserver(()=>{cancelGesture();if(Number.isFinite(rows[selected]))cy=rows[selected];draw()})
 const dismiss=()=>dialog.close()
 dialog.onclose=()=>{
  observer.disconnect();window.removeEventListener('pagehide',dismiss)
  canvas.width=canvas.height=1;dialog.remove()
 }
 document.body.append(dialog);dialog.showModal()
 observer.observe(canvas);window.addEventListener('pagehide',dismiss);draw()
}
