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
export function snapshot(r,sampled){
 const beats=usable(r,sampled.glare)
 if(!beats.length||beats.length!==r.beats.length||r.T!==sampled.T)return null
 const chosen=beats[r.first]||beats[0]
 const take=i=>sampled.data.slice(12544*i,12544*(i+1))
 const {ef,grade,T,passed}=r
 return {summary:{ef,grade,T,passed,beats},chosen,ED:take(chosen.ed),ES:take(chosen.es)}
}
export function pairReady(records,build,code,session){
 return ['file','cam'].every(arm=>records.some(({meta:m})=>m.build===build&&m.code===code&&
   m.arm===arm&&m.state==='complete'&&session.get(arm)?.id===m.id))
}
function paint(canvas,frame,points,edges,marks=[]){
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
  for(let i=18;i>=-18;i--)g.lineTo(...map(i<0?41+i:i))
  g.strokeStyle='#fff';g.lineWidth=2.5;g.stroke()
  if(edges)PocketEdges.draw(g,PocketEdges.classify(points,frame),map,5)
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
  if(marks.length===2)marks.length=0
  marks.push((e.clientY-rect.top)/rect.height*112)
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
 result.className='volumeList'
 details.append(title,el('p','Tap zero and full depth, or two known marks. Never use the video edges. Skip if cropped, tilted or uncertain. Results are for review only and are not saved.'),image,status,value,apply,reset,result)
 box.append(details)
 resetOutput()
}
export function showArm(box,title,item){
 const section=el('div');section.className='armReview'
 box.append(section)
 section.append(el('h2',title))
 if(!item){section.append(el('p','Unavailable · Check acquisition or tracing quality.'));return}
 const panels=el('div'),left=el('canvas'),right=el('canvas')
 panels.className='panels'
 const edge=el('button','Check edges'),borders=el('button','Hide lines')
 let show=true,edges=false
 function redraw(){
  for(const [i,phase] of ['ED','ES'].entries()){
   const canvas=i?right:left
   canvas.width=canvas.height=448
   paint(canvas,item[phase],show?item.chosen['points'+phase]:null,edges)
  }
  edge.textContent=edges?'Hide edges':'Check edges'
  borders.textContent=show?'Hide lines':'Show lines'
 }
 for(const [canvas,label] of [[left,'End diastole'],[right,'End systole']]){
  const wrap=el('div',label);wrap.append(canvas);panels.append(wrap)
 }
 edge.onclick=()=>{edges=!edges;show=true;redraw()}
 borders.onclick=()=>{show=!show;redraw()}
 section.append(el('p','EF '+item.summary.ef.toFixed(1)+'% · Single-plane median · '+item.summary.grade),panels,borders,edge,
  el('small','Teal circles indicate local edges. Orange squares are uncertain. Check the original image.'))
 redraw()
 addDepth(section,item)
}
