import {usable,point} from './motion.mjs'

// Both presentation modes sample the intended field before resizing.
export function captureFrame(ctx,video,monitor){
 const w=video.videoWidth,h=video.videoHeight,n=Math.min(w,h)
 if(n<64)throw Error('Invalid resolution')
 const z=monitor?PocketDepth.monitorBox(w,h):{x:(w-n)/2,y:(h-n)/2,w:n,h:n}
 const k=112/Math.max(z.w,z.h)
 ctx.fillStyle='black';ctx.fillRect(0,0,112,112)
 ctx.drawImage(video,z.x,z.y,z.w,z.h,(112-z.w*k)/2,(112-z.h*k)/2,z.w*k,z.h*k)
 const rgba=ctx.getImageData(0,0,112,112).data,gray=new Uint8Array(12544)
 for(let j=0;j<gray.length;j++)gray[j]=(rgba[4*j]+rgba[4*j+1]+rgba[4*j+2])/3
 return {gray,hot:window.hotspots(rgba).length>0}
}

// Only retain a representative pair of small frames in the current tab.
// Never include images or unsealed metrics in an export or in browser storage.
export function snapshot(r,sampled,reportable=true){
 const text=PocketDepth.efText(r)
 if(!text||r.T!==sampled.T||!Array.isArray(r.beats))return null
 const beats=usable(r,sampled.glare)
 const ok=reportable&&beats.length>0&&beats.length===r.beats.length
 const displayable=ok?beats:r.beats.filter(b=>b?.drawable&&Number.isInteger(b.ed)&&Number.isInteger(b.es)&&
   b.ed>=0&&b.ed<b.es&&b.es<r.T&&[b.pointsED,b.pointsES].every(p=>p?.length===84&&p.every(x=>Number.isFinite(x)&&x>=0&&x<=112)))
 const chosen=displayable.includes(r.beats[r.first])?r.beats[r.first]:displayable[0]
 if(!chosen)return {text,ok:false,displayable:[]}

 const take=i=>sampled.data.slice(12544*i,12544*(i+1))
 const {ef,grade,T,passed}=r
 const summary={ef,grade,T,passed,beats:r.beats,reason:r.reason}
 const canCalibrate=!sampled.glare&&PocketDepth.beats(summary,1).some(Boolean)
 return {text,ok,displayable,summary,canCalibrate,chosen,ED:take(chosen.ed),ES:take(chosen.es)}
}
export function pairReady(records,build,code,session){
 return ['file','cam'].every(arm=>records.some(({meta:m})=>m.build===build&&m.code===code&&
   m.arm===arm&&m.state==='complete'&&session.get(arm)?.id===m.id))
}
function paint(canvas,frame,points,edges,marks=[],beat,phase){
 const g=canvas.getContext('2d'),small=document.createElement('canvas')
 small.width=small.height=112
 const c=small.getContext('2d'),img=c.createImageData(112,112)
 for(let i=0;i<12544;i++)img.data.set([frame[i],frame[i],frame[i],255],4*i)
 c.putImageData(img,0,0)
 const k=canvas.width/112
 g.drawImage(small,0,0,canvas.width,canvas.height)
 if(points){
  const map=i=>point(points,i).map(v=>v*k)
  g.beginPath()
  for(const i of PocketEdges.arc(beat,phase))g.lineTo(...map(i))
  g.strokeStyle='#fff';g.lineWidth=2.5;g.stroke()
  PocketEdges.closePhase(g,beat,phase,map,3)
  if(edges)PocketEdges.draw(g,PocketEdges.classify(points,frame,beat.traceDepth?.[phase]||0),map,5)
 }
 g.strokeStyle='#ffe271';g.lineWidth=3
 for(const y of marks){g.beginPath();g.moveTo(0,y*k);g.lineTo(canvas.width,y*k);g.stroke()}
}
function el(tag,text){
 const node=document.createElement(tag)
 node.textContent=text||''
 return node
}
export function addDepth(box,item){
 const details=el('details'),title=el('summary','Set depth for beat-by-beat SV')
 const image=el('canvas'),value=el('input'),apply=el('button','Apply scale'),reset=el('button','Clear marks')
 const status=el('p'),result=el('div')
 image.width=image.height=448;image.className='depthFrame'
 image.setAttribute('aria-label','Tap the top and bottom of a known vertical distance on this image')
 value.type='number';value.min='0.01';value.max='100';value.step='any';value.inputMode='decimal';value.placeholder='Distance in cm'
 value.setAttribute('aria-label','Vertical distance in centimeters')
 const marks=[]
 function resetOutput(){
  result.textContent=''
  status.textContent=['Tap the top mark.','Tap the lower mark.','Check the two yellow lines and enter the distance.'][marks.length]
  apply.disabled=marks.length!==2
  paint(image,item.ED,null,false,marks)
 }
 image.onclick=e=>{
  const rect=image.getBoundingClientRect()
  const y=(e.clientY-rect.top)/rect.height*112
  if(marks.length===2)marks[Math.abs(marks[0]-y)<=Math.abs(marks[1]-y)?0:1]=y
  else marks.push(y)
  resetOutput()
 }
 value.oninput=resetOutput
 reset.onclick=()=>{marks.length=0;value.value='';resetOutput()}
 apply.onclick=()=>{
  const scale=PocketDepth.vertical(marks[0],marks[1],Number(value.value),112)
  if(!scale){status.textContent='Use two marks well apart, top first, and a positive distance.';return}
  status.textContent='Estimated single-plane volumes · '+value.value+' cm between marks'
  result.textContent=PocketDepth.display(PocketDepth.beats(item.summary,scale))
 }
 const full=el('button','Full-screen depth')
 full.onclick=()=>{
  const source=el('canvas')
  source.width=source.height=112;paint(source,item.ED,null,false)
  PocketDepth.edit({source,width:112,height:112,marks,cm:value.value,save:(points,cm)=>{
   marks.splice(0,marks.length,...points);value.value=String(cm)
   resetOutput();apply.onclick()
  }})
 }
 result.className='volumeList'
 details.append(title,el('p','Tap zero and full depth, or two known marks. Never use the video edges. Skip if cropped, tilted or uncertain. Results are for review only and are not saved.'),full,image,status,value,apply,reset,result)
 box.append(details)
 resetOutput()
}
export function showArm(box,title,item){
 const section=el('div');section.className='armReview'
 box.append(section)
 section.append(el('h2',title))
 if(!item){section.append(el('p','Unavailable · Check acquisition or tracing quality.'));return}
 const label=el('p',item.text+(item.ok?' · Single-plane median · '+item.summary.grade:' · Unreliable. Raw estimate only.'))
 label.className=item.ok?item.summary.grade:'unreliable'
 section.append(label)
 if(!item.chosen)return
 if(PocketEdges.note(item.chosen))section.append(el('p',PocketEdges.note(item.chosen)))
 const panels=el('div'),left=el('canvas'),right=el('canvas')
 panels.className='panels'
 const edge=el('button','Check edges'),borders=el('button','Hide lines')
 let show=true,edges=false
 function redraw(){
  for(const [i,phase] of ['ED','ES'].entries()){
   const canvas=i?right:left
   canvas.width=canvas.height=448
   paint(canvas,item[phase],show?item.chosen['points'+phase]:null,edges,[],item.chosen,phase)
  }
  edge.textContent=edges?'Hide edges':'Check edges'
  borders.textContent=show?'Hide lines':'Show lines'
 }
 for(const [canvas,label] of [[left,'End diastole'],[right,'End systole']]){
  const wrap=el('div',label);wrap.append(canvas);panels.append(wrap)
 }
 edge.onclick=()=>{edges=!edges;show=true;redraw()}
 borders.onclick=()=>{show=!show;redraw()}
 section.append(panels,borders,edge,
  el('small','The teal line joins the wall ends. Teal circles indicate local edges. Orange squares are uncertain. Check the original image.'))
 redraw()
 if(item.canCalibrate)addDepth(section,item)
}
