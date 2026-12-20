import {setupWindowCapture} from './capture.mjs'
import {setupFeedback} from './feedback.mjs'
import {usable,compareWidths,levels} from './widths.mjs'

const get=id=>document.getElementById(id)
const panel=get('phasePanel'),result=get('phasesOpen'),source=get('rcSources')
source.append(get('sources').content.cloneNode(true))
get('views').after(source)
source.hidden=false
get('durationChoice').onchange=()=>{recordingSeconds=Number(get('durationChoice').value)}
get('quick').before(get('trim'))
get('quick').prepend(get('runBox'))
get('analyze').addEventListener('click',()=>{get('trim').open=false})
get('trim').addEventListener('toggle',()=>{if(get('v').videoWidth)render()})
let initialized=false
get('v').addEventListener('emptied',()=>{initialized=false})
function openRange(){
  const video=get('v')
  if(initialized||!video.getAttribute('src')||!Number.isFinite(video.duration)||video.duration<=0)return
  initialized=true
  get('trim').open=video.duration>4
}
for(const event of ['loadeddata','durationchange'])get('v').addEventListener(event,openRange)
setupFeedback()
setupWindowCapture(blob=>{
  load(blob)
  get('msg').textContent='Window captured. Use Crop sector if the video has extra margins. Check the view before tracing.'
})
const label=document.querySelector('label[for=file]')
label.tabIndex=0
label.setAttribute('role','button')
label.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();get('file').click()}}
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()})
window.addEventListener('drop',e=>{
  if(!e.dataTransfer.types.includes('Files'))return
  e.preventDefault()
  if(document.querySelector('dialog[open]')||get('empty').hidden||get('cam').classList.contains('stop'))return
  const files=e.dataTransfer.files
  if(files.length!==1||!/^video\/(mp4|quicktime|webm)$/.test(files[0].type)){
    get('msg').textContent='Choose one MP4, MOV or WebM teaching loop.';return
  }
  load(files[0])
})

const colors=['#67ead4','#ffd26d','#ef9bff']
let current=null,overlay=true,zoom=true
function hideEstimate(){
  get('rcEstimate').textContent=''
  get('rcEstimate').hidden=true
  get('showEstimate').textContent='Show EF'
}
function clear(){
  panel.close()
  get('rcVolumes').textContent='';get('rcVolumes').hidden=true
  hideEstimate()
  result.hidden=result.disabled=true
  get('rcWidths').replaceChildren()
  get('beatInfo').textContent=get('rcQuality').textContent=''
  for(const phase of ['ED','ES'])get('rc'+phase).width=1
  current=null
}
function draw(){
  const arcs={ED:PocketEdges.arc(current.beat,'ED'),ES:PocketEdges.arc(current.beat,'ES')}
  const all=['ED','ES'].flatMap(phase=>arcs[phase].map(i=>current[phase].points[i]))
  const bounds=[0,1].map(i=>all.length?[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))]:[0,0])
  const {width,height}=current.ED.image
  const size=Math.min(width,height,Math.max(64,1.35*Math.max(...bounds.map(([lo,hi])=>hi-lo))))
  const [x,y]=bounds.map(([lo,hi],i)=>Math.max(0,Math.min((i?height:width)-size,(lo+hi-size)/2)))
  const canFocus=!!(arcs.ED.length&&arcs.ES.length)
  const focus=canFocus&&zoom&&bounds.every(([a,b],i)=>a>=[x,y][i]&&b<=[x,y][i]+size)
  get('rcZoom').disabled=!canFocus
  get('rcZoom').textContent=focus?'Full frame':'Focus LV'
  for(const phase of ['ED','ES']){
    const {image,points}=current[phase],canvas=get('rc'+phase)
    canvas.width=focus?560:image.width;canvas.height=focus?560:image.height
    const ctx=canvas.getContext('2d')
    if(focus){ctx.scale(560/size,560/size);ctx.translate(-x,-y)}
    ctx.drawImage(image,0,0)
    if(!overlay||!arcs[phase].length)continue
    const line=(indices,color,width)=>{
      ctx.beginPath()
      for(const i of indices)ctx.lineTo(...points[i])
      ctx.lineWidth=width*(focus?size:image.width)/340;ctx.strokeStyle=color;ctx.stroke()
    }
    const arc=arcs[phase]
    line(arc,'#00192299',3.5);line(arc,'white',1.4)
    PocketEdges.closePhase(ctx,current.beat,phase,i=>points[i],1.9*(focus?size:image.width)/340)
    if(get('rcEdges').checked)PocketEdges.draw(ctx,current.edges[phase],i=>points[i],(focus?size:image.width)/90)
    else if(current.ok)levels.forEach(({disk},i)=>line([disk,41-disk],colors[i],2.6))
  }
  get('rcLines').textContent=overlay?'Hide lines':'Show lines'
}
function showEstimate(){
  if(!current?.text||!current.ED||!current.ES)return
  const calibrated=!get('beatVolumes').hidden
  get('rcDepth').hidden=calibrated||!measuredLV||!PocketDepth.beats(current.r,1).some(Boolean)
  get('rcVolumes').hidden=!calibrated
  get('rcVolumes').textContent=calibrated?get('beatRows').textContent:''
  get('rcEstimate').className=current.ok?current.r.grade:'red'
  get('rcEstimate').textContent=current.text+(current.ok?'':' · Unreliable')+' · Single-plane Simpson median across '+current.r.beats.length+(current.r.beats.length===1?' complete beat.':' complete beats.')+' Teaching estimate only.'
  get('rcEstimate').hidden=false
  get('showEstimate').textContent='Hide EF'
}
window.rcReview={
  clear,
  begin(r,beat,glare,buf){
    hideEstimate()
    result.hidden=true
    for(const phase of ['ED','ES'])get('rc'+phase).width=1
    get('rcWidths').replaceChildren()
    get('rcDepth').hidden=true;get('rcVolumes').hidden=true;get('rcVolumes').textContent=''
    get('beatInfo').textContent='Loading pair…'
    get('showEstimate').hidden=true
    get('rcLines').disabled=get('rcZoom').disabled=true
    get('phasesOpen').disabled=true
    get('rcNext').disabled=true
    const ok=usable(r,glare).includes(beat)
    const edges={}
    for(const phase of ['ED','ES']){
      const j=beat[phase.toLowerCase()]
      edges[phase]=PocketEdges.classify(beat['points'+phase],buf.subarray(j*12544,(j+1)*12544),beat.traceDepth?.[phase]||0)
    }
    const text=PocketDepth.efText(r)
    current={r,beat,ok,edges,text}
    get('rcQuality').className=ok?r.grade:'red'
    get('rcQuality').textContent=ok?'Check the wall against the original loop.':text?text+' · Unreliable. Check the view and borders.':'EF unavailable. Check the source video.'
    result.hidden=false
    if(!beat.drawable&&panel.open)panel.close()
  },
  frame(phase,video,canvas,point){
    if(!current)return
    const image=document.createElement('canvas')
    image.width=canvas.width;image.height=canvas.height
    image.getContext('2d').drawImage(video,0,0,image.width,image.height)
    const points=Array.from({length:42},(_,i)=>point(i).map((v,k)=>v*(k?image.height/video.videoHeight:image.width/video.videoWidth)))
    current[phase]={image,points}
    if(!current.ED||!current.ES)return
    const {r,beat,ok}=current
    const n=r.beats.indexOf(beat)+1
    get('phasesOpen').disabled=false
    get('rcLines').disabled=get('rcZoom').disabled=false
    get('rcNext').disabled=false
    get('rcNext').hidden=r.beats.filter(b=>b.drawable).length<2
    get('beatInfo').textContent='Beat '+n+' of '+r.beats.length+(ok?' · Teal joins the wall ends. Check both borders.':' · '+(PocketEdges.note(beat)||'Unreliable tracing. Check both borders.'))
    get('rcWidths').replaceChildren()
    get('measureNote').hidden=!ok
    get('showEstimate').hidden=!current.text
    if(ok){
      compareWidths(beat).forEach(({name,percent},i)=>{
        const cell=document.createElement('div'),number=document.createElement('b')
        number.textContent=percent.toFixed(0)+'%'
        cell.append(name,number)
        get('rcWidths').append(cell)
      })
    }
    overlay=zoom=true;draw();showEstimate()
  }
}
get('phasesOpen').onclick=()=>{
  if(!current?.ED||!current.ES||busy)return
  get('v').pause()
  showEstimate()
  panel.showModal()
}
get('closePhase').onclick=()=>panel.close()
get('rcDepth').onclick=()=>{
  get('fullDepth').onclick()
  document.querySelector('.depthEditor[open]')?.addEventListener('close',()=>{
    if(panel.open&&current)showEstimate()
  },{once:true})
}
get('rcEdges').onchange=()=>{
  get('rcEdgeHint').hidden=!get('rcEdges').checked
  overlay=true
  if(current?.ED&&current.ES)draw()
}
get('rcZoom').onclick=()=>{zoom=!zoom;draw()}
get('rcLines').onclick=()=>{overlay=!overlay;draw()}
get('rcNext').onclick=()=>{
  if(busy||!current)return
  const {r,beat}=current
  const i=r.beats.indexOf(beat)
  const menu=get('beats')
  for(let offset=1;offset<r.beats.length;offset++){
    const next=(i+offset)%r.beats.length
    if(!r.beats[next].drawable)continue
    menu.value=String(next)
    menu.dispatchEvent(new Event('change'))
    break
  }
}
get('showEstimate').onclick=()=>{
  if(get('rcEstimate').hidden)showEstimate()
  else hideEstimate()
}
