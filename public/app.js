let localCache=null,files=[]
// Screen coordinates in the native video plane. The first and last points are hinge points.
function measure(p,lv){
 if(p.length<6)return 0
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
 let area=0
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length]
  area+=a.x*b.y-b.x*a.y
  if(Math.hypot(a.x-b.x,a.y-b.y)<1)return 0
  for(let j=i+2;j<p.length;j++){
   if(i===0&&j===p.length-1)continue
   const c=p[j],d=p[(j+1)%p.length]
   if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)||Math.max(a.y,b.y)<Math.min(c.y,d.y)||Math.max(c.y,d.y)<Math.min(a.y,b.y))continue
   if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return 0
  }
 }
 if(!lv)return Math.abs(area)/2
 const a=p[0],b=p.at(-1),x=(a.x+b.x)/2,y=(a.y+b.y)/2
 const dist=r=>Math.hypot(r.x-x,r.y-y)
 const apex=p.reduce((u,v)=>dist(u)>dist(v)?u:v),L=dist(apex)
 if(L<=dist(a)*1.1)return 0
 const u=(apex.x-x)/L,v=(apex.y-y)/L
 const q=p.map(r=>({s:(r.x-x)*u+(r.y-y)*v,t:(r.y-y)*u-(r.x-x)*v}))
 let sum=0
 for(let k=0;k<20;k++){
  const s=(k+.5)*L/20,hits=[]
  q.forEach((r,i)=>{
   const z=q[(i+1)%q.length]
   if((r.s>s)!==(z.s>s)) hits.push(r.t+(s-r.s)*(z.t-r.t)/(z.s-r.s))
  })
  if(hits.length!==2)return 0
  sum+=(hits[1]-hits[0])**2
 }
 return Math.PI/4*L/20*sum
}
if(typeof module!=='undefined')module.exports=measure

function square(w,h){
 const k=112/Math.max(w,h),dx=(112-w*k)/2,dy=(112-h*k)/2
 return {k,dx,dy,map:(p,i)=>[(p[i*2]-.5-dx)/k,(112.5-p[i*2+1]-dy)/k]}
}
function suspect(p){
 const dist=(a,b)=>Math.hypot(p[2*a]-p[2*b],p[2*a+1]-p[2*b+1])
 const L=dist(0,41)
 if(!Number.isFinite(L)||L<5||p.some(x=>x<1.5||x>111))return true
 for(let i=0;i<40;i++)if(i!==20&&dist(i,i+1)>.30*L)return true
 for(let i=1;i<=20;i++)if(dist(i,41-i)>1.15*L)return true
 return false
}
// Map a rectified image back to four clockwise video coordinates.
function project(q){
 const [a,b,c,d]=q
 for(let i=0;i<4;i++){
  const p=q[i],r=q[(i+1)%4],s=q[(i+2)%4]
  if((r.x-p.x)*(s.y-p.y)-(r.y-p.y)*(s.x-p.x)<=0)throw Error('Select a convex rectangle clockwise from the top left.')
 }
 const u=b.x-c.x,v=d.x-c.x,m=b.y-c.y,n=d.y-c.y
 const x=a.x-b.x+c.x-d.x,y=a.y-b.y+c.y-d.y
 const den=u*n-v*m,g=(x*n-v*y)/den,h=(u*y-x*m)/den
 if(Math.max(Math.abs(g),Math.abs(h))>.48||1+g+h<.55)throw Error('Angle too steep. Face the screen more directly.')
 return (s,t)=>{
  const w=1+g*s+h*t
  return [(a.x+(b.x*(1+g)-a.x)*s+(d.x*(1+h)-a.x)*t)/w,(a.y+(b.y*(1+g)-a.y)*s+(d.y*(1+h)-a.y)*t)/w]
 }
}
function perspectivePlane(z,quad,ratio){
 const w=quad?ratio:z.w,h=quad?1:z.h
 const map=quad?project(quad):(u,v)=>[z.x+u*w,z.y+v*h]
 const sq=square(w,h)
 return {w,h,map,sq,point(p,i,shift){
  const [x,y]=sq.map(p,i),xy=map(x/w,y/h)
  return [xy[0]+shift[0],xy[1]+shift[1]]
 }}
}
// Residual-dependent bilateral smoothing in flat regions only.
function smoothFrame(a){
 const out=a.slice()
 for(let y=1;y<111;y++)for(let x=1;x<111;x++){
  const i=y*112+x,p=a[i]
  if(p<8||p>240)continue
  let sum=0,wt=0,lo=p,hi=p
  for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++){
   const b=a[i+112*k+j],d=b-p,w=1/(1+d*d/256)
   sum+=w*b;wt+=w;lo=Math.min(lo,b);hi=Math.max(hi,b)
  }
  const mix=.65*Math.max(0,1-(hi-lo)/66)
  out[i]=Math.round(p+(sum/wt-p)*mix)
 }
 return out
}
// Estimate fine-scale noise from a subsample of non-clipped image blocks.
 // Median diagonal differences limit the influence of sparse bright edges.
function noisyWindow(data,T){
 let noisy=0,sampled=0
 for(let t=0;t<T;t+=Math.max(1,Math.floor(T/8))){
  let n=0,high=0
  for(let y=8;y<104;y+=2)for(let x=8;x<104;x+=2){
   const i=t*12544+y*112+x,a=data[i],b=data[i+1],c=data[i+112],d=data[i+113]
   const sum=a+b+c+d
   if(sum<80||sum>880)continue
   n++
   if(Math.abs(a+d-b-c)>=20)high++
  }
  if(n>=180){sampled++;if(high/n>=.59)noisy++}
 }
 return sampled>=4&&noisy>=.75*sampled
}
// Match textured peripheral patches to the first frame, never to the previous beat.
function landmarks(a){
 const list=[]
 for(let y=16;y<209;y+=16)for(let x=16;x<209;x+=16){
  if(x>56&&x<168&&y>56&&y<168)continue
  let sum=0,ss=0
  for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
   const v=a[(y+dy)*224+x+dx];sum+=v;ss+=v*v
  }
  const score=ss/121-(sum/121)**2
  if(score>220)list.push({x,y,score})
 }
 return list.sort((a,b)=>b.score-a.score).slice(0,32)
}
function translate(ref,now,points){
 const votes=[]
 for(const p of points){
  let best=Infinity,second=Infinity,u=0,v=0
  for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
   let err=0
   for(let k=-5;k<=5;k+=2)for(let j=-5;j<=5;j+=2){
    const a=(p.y+k)*224+p.x+j
    err+=Math.abs(ref[a]-now[a+dy*224+dx])
   }
   if(err<best){second=best;best=err;u=dx;v=dy}else if(err<second)second=err
  }
  if(best<36*14&&best<second*.87)votes.push({...p,u,v})
 }
 let cluster=[]
 for(const a of votes){
  const near=votes.filter(b=>Math.abs(a.u-b.u)<=1&&Math.abs(a.v-b.v)<=1)
  if(near.length>cluster.length)cluster=near
 }
 if(cluster.length<4||cluster.length<votes.length*.6||!cluster.some(a=>cluster.some(b=>Math.hypot(a.x-b.x,a.y-b.y)>84)))return null
 return ['u','v'].map(k=>cluster.map(p=>p[k]).sort((a,b)=>a-b)[Math.floor(cluster.length/2)])
}
function samplePlane(rgba,w,h,plan,shift){
 const out=new Uint8ClampedArray(112*112*4),{dx,dy,k}=plan.sq
 for(let j=0;j<112;j++)for(let i=0;i<112;i++){
  const u=(i+.5-dx)/(plan.w*k),v=(j+.5-dy)/(plan.h*k)
  if(u<0||u>1||v<0||v>1)continue
  const pos=plan.map(u,v),x=pos[0]+shift[0]-.5,y=pos[1]+shift[1]-.5
  if(x<0||x>=w-1||y<0||y>=h-1)continue
  const a=Math.floor(x),b=Math.floor(y),fx=x-a,fy=y-b
  for(let ch=0;ch<3;ch++){
   const ix=(b*w+a)*4+ch,iy=ix+4*w
   out[(j*112+i)*4+ch]=(1-fy)*((1-fx)*rgba[ix]+fx*rgba[ix+4])+fy*((1-fx)*rgba[iy]+fx*rgba[iy+4])
  }
  out[(j*112+i)*4+3]=255
 }
 return out
}
function gray(px){
 const a=new Uint8Array(px.length/4)
 for(let i=0;i<a.length;i++)a[i]=(px[4*i]+px[4*i+1]+px[4*i+2])/3
 return a
}
function agreement(r){return r.reason}

// All model and runtime assets are installed before any cine can be read.

let runId=0,terminateJob=null,display=null,animation=0
const stageKey='pocket-stage-'+location.pathname
let previousStage=''
function checkpoint(s){
 if(s===previousStage)return
 previousStage=s
 try{if(s)localStorage.setItem(stageKey,s);else localStorage.removeItem(stageKey)}catch{}
}
async function sendAssets(w,rv,special){
 if(!localCache)throw Error('Finish offline setup first.')
 const parts={}
 for(const e of files){
  if(e.name.endsWith('.onnx')&&(rv||special==='frametracer'&&e.name!=='frametracer.onnx'))continue
  const res=await localCache.match(new URL(e.name,location.href).href)
  if(!res)throw Error('Missing '+e.name+'. Reopen online.')
  const data=await res.arrayBuffer()
  const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
  if(sum!==e.sum)throw Error('File check failed for '+e.name)
  parts[e.name]=new Uint8Array(data)
 }
 if(special==='atria'||special==='rvAssist'){parts['atria.onnx']=rv[0];parts['atriav2.onnx']=rv[1]}
 else if(rv)parts[special+'.onnx']=rv
 w.postMessage({type:'boot',pack:parts,special},Object.values(parts).map(a=>a.buffer))
}
function job(data,progress,rv=null,special=rv?'rv':null,seriesLength,meta){
 if(terminateJob||worker)throw Error('Wait for the current analysis or stop Live EF.')
 return new Promise((resolve,reject)=>{
  const loc='./worker.js'
  let task,timer,ended=false
  function done(err,result){
   if(ended)return;ended=true;clearTimeout(timer);task?.terminate();terminateJob=null
   if(err)reject(Error(err));else resolve(result)
  }
  function arm(){clearTimeout(timer);timer=setTimeout(()=>done('No response from the model for 60 s. Try a shorter clip.'),60000)}
  terminateJob=()=>done('Stopped')
  try{
   task=new Worker(loc)
   task.onerror=()=>done('Analysis worker stopped. Retry with a shorter recording.')
   task.onmessageerror=()=>done('Unable to read the model result.')
   task.onmessage=({data:d})=>{
    arm()
    if(d.type==='ready'){
     if(!data)return done(null,true)
     task.postMessage({type:special||'recorded',data,T:data.length/12544,seriesLength,...meta})
    }else if(d.type==='progress')progress(d.stage,d.f,d.count,d.total)
    else if(d.result)done(null,d.result)
    else done(d.reason||d.message||'No model result returned.')
   }
   arm();sendAssets(task,rv,special).catch(e=>done(e.message))
  }catch(e){done(e.message)}
 })
}
function clearCompare(){
 clearInterval(animation);animation=0;display=null
 $('compare').hidden=true;$('delta').textContent='';$('baseline').disabled=false
 $('baseline').hidden=true;$('baseline').onclick=null
 for(const id of ['before','after'])$(id).width=112
}
function paintPair(i){
 if(!display)return
 const {raw,buf,shifts}=display
 const at=i*12544
 for(const id of ['before','after']){
  const g=$(id).getContext('2d'),img=g.createImageData(112,112)
  for(let j=0;j<12544;j++){
   const a=raw[at+j],b=buf[at+j],val=id==='before'?a:$('diff').checked?Math.min(255,Math.abs(b-a)*8):b
   img.data[j*4]=img.data[j*4+1]=img.data[j*4+2]=val;img.data[j*4+3]=255
  }
  g.putImageData(img,0,0)
 }
 $('compareTime').textContent=(display.start+i/50).toFixed(2)+' s · shift '+shifts[i].map(x=>x.toFixed(1)).join(', ')+' px'
 $('compareBar').value=i
 $('afterLabel').textContent=$('diff').checked?'Difference ×8':'Model input'
}
function replay(on){
 clearInterval(animation);animation=0
 $('replay').textContent=on?'Pause comparison':'Replay comparison'
 if(on&&display)animation=setInterval(()=>paintPair((+$('compareBar').value+2)%display.T),40)
}
function showCompare(raw,buf,pipe,T,id,blocked){
 let total=0,count=0,max=0,peak=0
 for(let i=0;i<T;i++){
  let d=0
  for(let j=i*12544;j<(i+1)*12544;j++)d+=Math.abs(raw[j]-buf[j])
  if(d)count++
  total+=d
  if(d>max){max=d;peak=i}
 }
 display={raw,buf,T,start:pipe.start,shifts:pipe.shifts}
 const moved=pipe.shifts.filter(([x,y])=>x||y).length
 $('compare').hidden=false;$('compareBar').max=T-1;$('diff').checked=false
 $('changes').textContent=(count?count+' of '+T+' frames changed · mean absolute change '+(total/buf.length).toFixed(2)+' / 255.':'Inputs identical. No pixel changes.')+
  ($('stabilize').checked?' Stabilization shifted '+moved+' frames.':'')+
  ($('denoise').checked?' Speckle filter on.':'')+(quad?' Perspective applied.':'')
 $('replay').onclick=()=>replay(!animation)
 $('compareBar').oninput=()=>{replay(false);paintPair(+$('compareBar').value)}
 $('diff').onchange=()=>paintPair(+$('compareBar').value)
 replay(false);paintPair(peak)
 if(!count){$('delta').textContent='No separate baseline run needed.';return}
 $('baseline').hidden=false
 $('baseline').onclick=async()=>{
  if(busy||terminateJob||id!==runId)return
  const corrected=display.ef
  replay(false);lock(true);$('baseline').disabled=true
  $('delta').textContent='Analyzing the original full frame...'
  checkpoint('baseline models');meterFor('state',null,'Loading baseline models...')
  try{
   const b=await job(raw,(...args)=>inferMeter('state',...args))
   if(id!==runId)return
   const ef=x=>Number.isFinite(x)?x.toFixed(1)+'%':'unavailable'
   $('delta').textContent='Original ('+(blocked?'red, possible glare':b.grade)+') '+ef(b.ef)+' · corrected '+ef(corrected)+
    (Number.isFinite(b.ef)&&Number.isFinite(corrected)?' · change '+(corrected-b.ef).toFixed(1)+' points. Different does not imply more accurate.':' · '+b.reason)
   meterFor('state',100,'Comparison complete')
  }catch(e){if(id===runId){$('delta').textContent='Baseline unavailable. '+e.message;meterFor('state',null,'')}}
  finally{if(id===runId){checkpoint('');lock(false);$('baseline').disabled=false}}
 }
}

let interrupted=''
try{interrupted=localStorage.getItem(stageKey);localStorage.removeItem(stageKey)}catch{}
function lightFor(id,grade,reason){
 const node=$(id)
 node.className='rating '+grade
 node.textContent=({red:'Red / unreliable raw output. ',yellow:'Yellow / limited agreement. ',green:'Green / consistent estimates. '})[grade]+reason
}
function meterFor(id,percent,title){
 const bar=$(id+'Bar')
 bar.hidden=!title
 if(percent==null)bar.removeAttribute('value')
 else bar.value=Math.floor(percent)
 $(id).textContent=title?(percent==null?'':Math.floor(percent)+'% · ')+title:''
}
function inferMeter(id,stage,f,count,total){
 if(id==='state')checkpoint(stage==='frames'?'tracing frames':'checking pairs')
 const trace=stage==='frames'
 meterFor(id,trace?20+65*f:85+13*f,(trace?'Tracing frames ':'Checking ED/ES pairs ')+count+' / '+total)
}
// Three teaching groups. The number stays beside them, and neither is a
// diagnosis. Without a beat that can be trusted, say so instead of a group.
function efGroup(ef){
 if(!Number.isFinite(ef)||ef<=0||ef>=100)return 'Can\'t tell'
 return ef<30?'Severe':ef<50?'Moderate':'Normal'
}
// Weak hearts tend to read too high, so the lower part of each milder group
// carries a prompt to look again. The groups themselves stay at 30 and 50.
function efPrompt(ef){
 return ef>=30&&ef<40?'Could be severe':ef>=50&&ef<55?'Could be reduced':''
}
function resetAI(){window.clipReview?.clearCurrent();rawLV=null;measuredLV=null;lvPair=null;$('includePair').onclick=null;$('selection').textContent='';$('pairNote').textContent='';terminateJob?.();clearCompare();checkpoint('');$('state').className='';$('median').textContent='';meterFor('state',null,'');analysis=null;clearTrack();$('trackinfo').textContent=''
 runId++
 $('report').hidden=true;$('beats').disabled=false;$('beats').onchange=null;$('beats').replaceChildren()
 for(const id of ['ED','ES']){$(id).width=1;$(id).height=1}
 $('analyze').disabled=false;$('state').textContent=''
}
function moveTo(sec){
 if(!v.seeking&&Math.abs(v.currentTime-sec)<.00001)return Promise.resolve()
 return new Promise((ok,fail)=>{
  const timer=setTimeout(()=>done(true),4000)
  function done(err){clearTimeout(timer);v.removeEventListener('seeked',ready);err?fail(Error('Frame seek failed. Try H.264 MP4.')):ok()}
  function ready(){done(false)}
  v.addEventListener('seeked',ready);v.currentTime=sec
 })
}
function drawReview(id,p,index,beat){
 const canvas=$(id),w=v.videoWidth,h=v.videoHeight
 canvas.width=Math.round(w*Math.min(1,720/Math.max(w,h)));canvas.height=Math.round(h*canvas.width/w)
 const g=canvas.getContext('2d'),pt=i=>analysis.plan.point(p,i,analysis.shifts[index])
 g.scale(canvas.width/w,canvas.height/h);g.drawImage(v,0,0,w,h)
 g.lineWidth=1.8*w/canvas.width;g.strokeStyle=id==='ED'?'#65dfc9':'#ffba62'
 const arc=PocketEdges.arc(beat,id)
 if(!arc.length)return
 g.beginPath();for(const i of arc)g.lineTo(...pt(i))
 g.stroke()
 PocketEdges.closePhase(g,beat,id,pt,g.lineWidth)
 if(PocketEdges.note(beat))return
 g.globalAlpha=.6;g.lineWidth*=.6;g.beginPath()
 for(let i=0;i<20;i++){g.moveTo(...pt(i));g.lineTo(...pt(41-i))}
 g.stroke()
}
function lock(b){busy=b;$('chambers').inert=b;$('includePair').disabled=b||!$('includePair').onclick;$('beats').disabled=b;$('baseline').disabled=b;$('adjust').inert=b;
 for(const id of ['monitorCrop','suggest','crop','uncrop','play','prev','next','bar','lv','rv','view','undo','reset','analyze','cam','file'])$(id).disabled=b
 $('autoClean').disabled=b;$('segmentMap').inert=b;renderMap()
 $('quick').inert=b;$('screen').inert=b;$('manual').inert=b;tools()
}
// Read a few short bursts from the chosen interval at low resolution and let
// the tracing model find the LV. Landscape and portrait use the same path.
async function frameLV(start,T,check){
 const scale=Math.min(1,448/Math.max(v.videoWidth,v.videoHeight))
 const w=Math.round(v.videoWidth*scale),h=Math.round(v.videoHeight*scale)
 const low=document.createElement('canvas');low.width=w;low.height=h
 const g=low.getContext('2d',{willReadFrequently:true})
 const slots=new Map(),stacks=[.15,.38,.62,.85].map(f=>{
  const mid=Math.round(f*(T-1))
  return Array.from({length:13},(_,j)=>{
   const t=Math.max(0,Math.min(T-1,mid+4*(j-6)))
   if(!slots.has(t))slots.set(t,slots.size)
   return slots.get(t)
  })
 })
 const data=new Uint8Array(slots.size*w*h)
 let n=0
 for(const [t,i] of [...slots].sort((a,b)=>a[0]-b[0])){
  meterFor('state',null,'Finding the LV '+(++n)+' / '+slots.size)
  await moveTo(start+t/50);check()
  g.drawImage(v,0,0,w,h)
  data.set(gray(g.getImageData(0,0,w,h).data),i*w*h)
 }
 const {box}=await job(data,()=>{},null,'frametracer',undefined,{w,h,stacks})
 return box?{x:box.x/scale,y:box.y/scale,w:box.side/scale,h:box.side/scale}:null
}
// One retry on another part of a longer clip when the preset interval gives no
// trustworthy beat. Never move an interval the user chose.
function otherWindow(){
 const saved=clipRanges.get('lv'),{start,length,duration}=scanRange('lv')
 if(saved&&!saved.auto||longScans.has('lv')||duration-length<.5)return null
 return {start:start>0?Math.max(0,start-length):Math.min(duration-length,length),length}
}
document.getElementById('analyze').onclick=async retry=>{
 if(busy||terminateJob||rvSaving)return
 if(stream||!v.src||!lv||!Number.isFinite(v.duration)||!v.videoWidth){$('state').textContent='Load a centered apical four-chamber clip and select LV first.';return}
 if(drawing||picking){$('light').textContent='Finish or cancel the crop before analysis.';return}
 v.pause();active='';resetAI();render()
 let again=null
 const id=runId,t0=performance.now(),check=()=>{if(id!==runId)throw Error('Cancelled')}
 const status=s=>{check();$('state').textContent=s}
 lock(true)
 try{
  checkpoint('reading frames');$('proc').textContent=''
  if(v.duration<1)throw Error('Use at least one second of video.')
  const {start,length}=scanRange('lv')
  const T=sampleCount('lv',length,50),buf=new Uint8Array(T*12544),original=new Uint8Array(buf.length)
  let baselineHot=0,blocked=false,glare=false
  const tmp=document.createElement('canvas');tmp.width=tmp.height=112
  const g=tmp.getContext('2d',{willReadFrequently:true})
  let z=zone()
  let automatic=!region&&!quad&&$('phoneCrop').checked?'LV framed automatically':''
  if(automatic){
   let found=null
   try{found=await frameLV(start,T,check)}
   catch(e){check();if(e.message==='Stopped')throw e}
   check()
   if(found)z=found
   else if(v.videoHeight>v.videoWidth*1.2){
    await moveTo(start);check()
    const {x,y,side}=readSector().box
    z={x,y,w:side,h:side};automatic='LV not located, sector crop used'
   }else automatic='LV not located, full frame used'
  }
  const pipe=pipeline(z);pipe.start=start;pipe.previewBox=z;let hot=0
  for(let i=0;i<T;i++){
   if(i%4===0){check();meterFor('state',20*i/T,'Reading frames '+i+' / '+T)}
   await moveTo(start+i/50);check()
   const orig=frame(g,{x:0,y:0,w:v.videoWidth,h:v.videoHeight})
   original.set(gray(orig),i*12544)
   baselineHot=hotspots(orig).length?baselineHot+1:0
   if(baselineHot>=5)blocked=true
   const px=pipe.input(g)
   const boxes=hotspots(px)
   hot=boxes.length?hot+1:0
   if(hot>=5)glare=true
   const raw=gray(px);buf.set(pipe.filter?smoothFrame(raw):raw,i*12544)
  }
  const cleaned=!pipe.filter&&$('autoClean').checked&&!glare&&noisyWindow(buf,T)
  if(cleaned)for(let i=0;i<T;i++)buf.set(smoothFrame(buf.subarray(i*12544,(i+1)*12544)),i*12544)
  if(cleaned||pipe.filter||quad||region||$('stabilize').checked)showCompare(original,buf,pipe,T,id,blocked)
  checkpoint('loading models');meterFor('state',20,'Loading models locally...')
  await new Promise(ok=>setTimeout(ok,30));check()
  const t1=performance.now()
  const r=await job(buf,(...args)=>{check();inferMeter('state',...args)},null,null,undefined,{steady:true})
  check()
  if(retry!==true&&r.passed===0&&(again=otherWindow()))return
  if(display)display.ef=r.ef
  if(glare||pipe.missed()){
   r.grade='red';r.reason=(glare?'Possible glare. ':'')+(pipe.missed()?pipe.missed()+' frames could not be stabilized. ':'')+r.reason
  }
  checkpoint('drawing contours')
  meterFor('state',99,'Drawing contours...');analysis=pipe;keepTrace(r,glare,buf);
  if(!quad&&!glare&&!pipe.missed())measuredLV={r,k:pipe.plan.sq.k}
  lightFor('agreement',r.grade,agreement(r)+(automatic?' · '+automatic:'')+' · '+pipe.describe()+' · Original frames shown');const t2=performance.now()
  const text=PocketDepth.efText(Number.isFinite(r.kept)?{...r,ef:r.kept}:r)
  rawLV=text?{text:efGroup(r.kept)+' · '+text,prompt:efPrompt(r.kept),grade:r.grade}:null
  const included=new Set(text?r.beats.filter(b=>!b.flag):[])
  let edited=false
  function summary(){
   window.clipReview?.update(r,start,length,included)
   const values=[...included].map(b=>b.ef).sort((a,b)=>a-b),n=values.length
   const count=n+' of '+r.beats.length+' pairs'
   const median=n?(values[(n-1)>>1]+values[n>>1])/2:null
   $('selection').textContent=edited?(n?'Your selection: '+median.toFixed(1)+'% ('+count+')':'No pairs selected'):
    r.passed===r.beats.length?count+' passed pair checks.':
    count+' passed pair checks.'+(Number.isFinite(r.screened)&&!glare&&!pipe.missed()?' Screened median: '+r.screened.toFixed(1)+'%':'')
   r.beats.forEach((b,i)=>{
    $('beats').options[i].text=(included.has(b)?'Included':'Excluded')+' / '+(i+1)+' / '+(Number.isFinite(b.ef)?b.ef.toFixed(1)+'%':'No EF')+(b.flag?' / Check':'')
   })
   const b=r.beats[+$('beats').value]
   $('includePair').textContent=included.has(b)?'Exclude this pair':'Include this pair'
  }
  async function review(i){
   v.pause();lock(true);$('beats').disabled=true
   try{
    const beat=r.beats[i]
    track.review=i;track.motion=track.pairs[i];track.selected=null;wallControls()
    lvPair=beat.drawable&&Number.isFinite(beat.ef)?{...beat,start,median:r.ef,grade:r.grade}:null
    $('includePair').onclick=null
    $('pairNote').textContent=(start+beat.ed/50).toFixed(2)+' to '+(start+beat.es/50).toFixed(2)+' s · '+(beat.issues.join('. ')||'Check both outlines before including.')
    $('pairNote').className=beat.flag?'red':''
    summary()
    for(const key of ['ED','ES'])$(key).width=1
    if(!beat.drawable)throw Error('Contours unavailable for this pair.')
    for(const phase of ['ES','ED']){
     check();await moveTo(start+beat[phase.toLowerCase()]/50);check();drawReview(phase,beat['points'+phase],beat[phase.toLowerCase()],beat)
    }
    if(Number.isFinite(beat.ef)&&(!beat.traceDepth||!PocketEdges.note(beat)))$('includePair').onclick=()=>{
     if(busy||id!==runId)return
     if(included.has(beat))included.delete(beat);else included.add(beat)
     edited=true;summary()
     track.included=r.beats.map(b=>included.has(b)&&!b.flag)
     motionPanel();render()
    }
    $('report').hidden=false
   }catch(e){if(id===runId){
    for(const key of ['ED','ES'])$(key).width=1
    $('proc').textContent=e.message
    lightFor('agreement','red','Review unavailable. '+r.reason)
    $('median').className='red'
   }}finally{if(id===runId){lock(false);$('beats').disabled=false;render()}}
  }
  r.beats.forEach((b,i)=>$('beats').appendChild(new Option('Pair '+(i+1)+' / '+((Number.isFinite(b.ef)?b.ef.toFixed(1)+'%':'No EF')+(b.flag?' / Check':' '))+' / '+(start+b.ed/50).toFixed(2)+' to '+(start+b.es/50).toFixed(2)+' s',i)))
  $('beats').onchange=()=>review(+$('beats').value).catch(e=>{if(id===runId){$('report').hidden=true;status(e.message)}})
  $('median').textContent=rawLV?[rawLV.text,rawLV.prompt].filter(Boolean).join(' · '):'EF unavailable'
  $('median').className=r.grade;$('report').hidden=false
  const first=r.first;$('beats').value=String(first);await review(first)
  check();meterFor('state',100,'Complete · '+T+' frames'+(cleaned?' · Auto denoise':'')+(r.skipped?' · '+r.skipped+' incomplete or ambiguous skipped':'')+' · inference '+((t2-t1)/1000).toFixed(1)+' s · total '+((performance.now()-t0)/1000).toFixed(1)+' s')
 }catch(e){if(id===runId){
  if(retry!==true&&/^No complete beat/.test(e.message)&&(again=otherWindow()))return
  meterFor('state',null,'');lightFor('state','red','No EF. '+e.message);$('report').hidden=true
 }}
 finally{
  if(id===runId){checkpoint('');lock(false)}
  if(again&&id===runId){
   clipRanges.set('lv',again);rangeNotices.set('lv','Earlier part used');rangePaint=''
   await $('analyze').onclick(true)
  }
 }
}

const $=id=>document.getElementById(id),v=$('v'),c=$('c'),ctx=c.getContext('2d'),bar=$('bar'),view=$('view')
// A conservative highlight detector. The camera can clip bright tissue too.
function hotspots(rgba){
 const n=112,N=n*n,mask=new Uint8Array(N),queue=new Int32Array(N),out=[]
 for(let i=0;i<N;i++){
  const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2]
  if(Math.min(r,g,b)>=245||(r>246&&g>208&&r-b>32))mask[i]=1
 }
 for(let i=0;i<N;i++){
  if(!mask[i])continue
  let size=1,x0=n,x1=0,y0=n,y1=0,warm=0
  queue[0]=i;mask[i]=0
  for(let j=0;j<size;j++){
   const a=queue[j],x=a%n,y=Math.floor(a/n)
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   if(rgba[4*a]-rgba[4*a+2]>32)warm++
   for(const b of [a-1,a+1,a-n,a+n]){
    if(mask[b]&&Math.abs(b%n-x)<=1){mask[b]=0;queue[size++]=b}
   }
  }
  if((size>=38||warm>=16)&&x1-x0>=2&&y1-y0>=2)out.push({x0,x1,y0,y1})
 }
 return out
}
function zone(){
 return region||{x:0,y:0,w:v.videoWidth,h:v.videoHeight}
}
function frame(g,z,source=v){
 const {k,dx,dy}=square(z.w,z.h)
 g.fillStyle='black';g.fillRect(0,0,112,112)
 g.drawImage(source,z.x,z.y,z.w,z.h,dx,dy,z.w*k,z.h*k)
 return g.getImageData(0,0,112,112).data
}
let region=null,anchor=null,drawing=false,monitor=0,spots=[]
// Estimate a fixed square around moving image content. Not a view classifier.
function motionBox(frames,w,h){
 const n=112,cols=Array(n).fill(0),rows=Array(n).fill(0)
 for(let i=0;i<n*n;i++){
  let lo=255,hi=0,changes=0,prev=null
  for(const f of frames){
   const value=f[i]
   if(prev!==null&&Math.abs(value-prev)>10)changes++
   prev=value;lo=Math.min(lo,value);hi=Math.max(hi,value)
  }
  if(hi-lo>26&&changes>=3&&lo<210){cols[i%n]++;rows[Math.floor(i/n)]++}
 }
 function bounds(counts){
  const total=counts.reduce((a,b)=>a+b,0)
  if(total<250)return null
  const threshold=Math.max(4,Math.max(...counts)*.07)
  const good=counts.map((c,i)=>c>=threshold&&((counts[i-1]||0)>=threshold||(counts[i+1]||0)>=threshold))
  return [good.indexOf(true),good.lastIndexOf(true)+1]
 }
 const X=bounds(cols),Y=bounds(rows)
 if(!X||!Y||X[0]<0||Y[0]<0)return null
 const {dx,dy,k}=square(w,h)
 const x=(X[0]-dx)/k,y=(Y[0]-dy)/k,bw=(X[1]-X[0])/k,bh=(Y[1]-Y[0])/k
 if(Math.min(bw,bh)<.24*Math.min(w,h))return null
 const pad=Math.max(bw,bh)*.16
 const left=Math.max(0,x-pad),top=Math.max(0,y-pad)
 const box={x:left,y:top,w:Math.min(w,x+bw+pad)-left,h:Math.min(h,y+bh+pad)-top}
 return box.w*box.h<w*h*.93?box:null
}
// Clip selection is in source seconds. LA and RA share a scan. The other
// models have different frame budgets, so each remembers its own interval.
const clipRanges=new Map(),longScans=new Set()
let rangeDrag=null,rangePaint=''
function rangeKind(){
 if(plane==='plax')return 'plax'
 if(plane!=='a4c'||chamber==='rv'&&view.selectedIndex===2)return plane+'-manual'
 return isAtrium()?'atria':chamber
}
function scanRange(kind=rangeKind()){
 const duration=v.duration,long=longScans.has(kind)
 const manual=kind.endsWith('-manual')
 const limit=kind==='plax'?64/15:kind==='rv'?2:kind==='atria'?3:manual?duration:4
 const max=Math.min(duration,limit),min=Math.min(max,kind==='plax'?2:manual ? .1 : 1)
 const saved=clipRanges.get(kind)
 const length=saved?Math.min(max,Math.max(min,saved.length)):
  Math.min(max,long||manual||kind==='plax'||kind==='lv'?max:kind==='atria'?1.8:2)
 const start=saved?Math.max(0,Math.min(duration-length,saved.start)):
  long||manual||kind==='plax'?0:duration-length
 return {kind,duration,min,max,start,length,end:Math.min(duration,start+length),loop:saved?.loop,manual}
}
function loopingRange(){
 return !stream&&url&&clipRanges.get(rangeKind())?.loop===true
}
function clearRangeResults(kind){
 // Keep user traces and edited contours. Only retire automatic drafts from
 // the old scan, never measurements from another chamber or saved view.
 if(kind==='lv'){resetAI();$('proc').textContent='';resetZoom()}
 if(kind==='plax'){study.ef=null;study.notice=''}
 if(kind==='atria'){
  for(const a of [study.la,study.ra]){
   if(a.scan&&a.area?.auto&&!a.area.undo?.length&&!a.area.saved)delete a.area
   delete a.scan
  }
  study.notice=[study.la,study.ra].some(a=>a.area?.points.length)?'Saved outlines kept. Clear a saved outline to analyze that chamber again.':''
  resetZoom()
 }
 if(kind==='rv'){
  const pair=[traces.ed,traces.es]
  if(pair.every(a=>a?.auto&&!a.undo?.length)){delete traces.ed;delete traces.es}
  rvNotice=traces.ed||traces.es?'Saved phases kept. Clear both phases to analyze again.':''
  resetZoom()
 }
}
// Keep only time and cue codes. Apply once when the recorded file has a
// finite duration, including browsers that initially report Infinity.
let capture=null,pendingCapture=null,rangeSamples=null,searchJob=null
const rangeNotices=new Map()
function autoLimit(r){return r.manual?Math.min(4,r.max):r.max}
function adoptCapture(){
 if(!pendingCapture||!url||!v.videoWidth||v.readyState<2||!Number.isFinite(v.duration)||v.duration<=0)return
 const {samples,elapsed}=pendingCapture
 pendingCapture=null
 if(busy||clipRanges.size||longScans.size)return
 if(elapsed>0&&Math.abs(v.duration-elapsed)<=Math.max(.45,.06*elapsed)){
  rangeSamples=samples.map(s=>({t:s.t*v.duration/elapsed,key:s.key}))
 }
 for(const kind of ['lv','rv','atria','plax','psax-manual','sc4-manual']){
  const r=scanRange(kind)
  const next=rangeSamples&&steadyRange(rangeSamples,r.duration,autoLimit(r))
  if(next)clipRanges.set(kind,next)
  else if(r.duration>2)rangeNotices.set(kind,'Check range')
 }
 rangePaint=''
 if(clipRanges.has(rangeKind())&&v.paused)v.currentTime=scanRange().start
}
function stopSearch(){
 if(!searchJob)return
 const job=searchJob
 searchJob=null;job.abort();rangePaint=''
}
function searchButton(){
 const b=document.createElement('button')
 b.textContent='Find steady range'
 b.onclick=findSteadyRange
 $('rangeHint').before?.(b)
 return b
}
// Imported files keep their original defaults. Scan only on request, on
// a temporary local decoder so the visible player never races through frames.
async function findSteadyRange(){
 if(searchJob){stopSearch();showRange(true);return}
 if(!url||stream||busy||$('clipRange').inert)return
 const r=scanRange(),source=url,kind=r.kind
 const controller=searchJob=new AbortController()
 controller.kind=kind
 const signal=controller.signal
 let video
 try{
  rangePaint='';rangeNotices.delete(kind);showRange(true)
  if(!rangeSamples){
   video=document.createElement('video')
   video.muted=true;video.playsInline=true;video.preload='auto'
   const canvas=document.createElement('canvas');canvas.width=canvas.height=112
   const g=canvas.getContext('2d',{willReadFrequently:true})
   const samples=[],observe=cameraObserver()
   function ready(event,action){
    return new Promise((resolve,reject)=>{
     const timer=setTimeout(failed,4000)
     function failed(){finish(true)}
     function loaded(){finish(false)}
     function finish(error){
      clearTimeout(timer);signal.removeEventListener('abort',failed)
      video.removeEventListener('error',failed);video.removeEventListener(event,loaded)
      if(error)reject(Error('Preview unavailable'))
      else resolve()
     }
     signal.addEventListener('abort',failed)
     video.addEventListener('error',failed);video.addEventListener(event,loaded)
     try{action()}catch{failed()}
    })
   }
   await ready('loadeddata',()=>{video.src=source})
   const w=video.videoWidth,h=video.videoHeight
   if(!w||!h)throw Error('No video')
   // Bound the seek count on long imports. Never join unobserved gaps.
   const blocks=r.duration<=60?1:12,span=blocks===1?r.duration:5
   const n=Math.ceil(span/.32)
   for(let b=0;b<blocks;b++)for(let i=0;i<=n;i++){
    const from=blocks===1?0:b*(r.duration-span)/(blocks-1)
    const t=Math.min(r.duration-.01,from+i*span/n)
    if(signal.aborted)return
    if(t>0)await ready('seeked',()=>{video.currentTime=t})
    if(signal.aborted)return
    const px=frame(g,{x:0,y:0,w,h},video)
    samples.push({t,key:observe(px,w,h,t)})
    findButton.textContent='Cancel · '+Math.round(100*(b*(n+1)+i+1)/(blocks*(n+1)))+'%'
   }
   rangeSamples=samples
  }
  if(signal.aborted||url!==source||busy||rangeKind()!==kind)return
  const next=steadyRange(rangeSamples,r.duration,autoLimit(r))
  if(next){
   searchJob=null
   applyRange({...next,loop:r.loop},'start',false)
  }else rangeNotices.set(kind,'Check range')
 }catch{
  if(!signal.aborted)rangeNotices.set(kind,'Check range')
 }finally{
  if(video){video.removeAttribute('src');video.load()}
  if(searchJob===controller)searchJob=null
  if(url===source){rangePaint='';showRange(true)}
 }
}
let findButton
function showRange(clip){
 const panel=$('clipRange')
 panel.hidden=!clip||!Number.isFinite(v.duration)||v.duration<=0
 panel.inert=busy||rvSaving||drawing||picking||scaling||!!saxMarks
 if(panel.hidden){rangeDrag=null;rangePaint='';return}
 const r=scanRange()
 if(rangeDrag?.kind!==r.kind||panel.inert)rangeDrag=null
 if(searchJob&&(panel.inert||searchJob.kind!==r.kind))stopSearch()
 const {start,end,length,min,max,duration}=r
 const automatic=clipRanges.get(r.kind)?.auto,notice=rangeNotices.get(r.kind)
 const loop=!!r.loop
 $('longScan').checked=longScans.has(r.kind)
 if(v.loop!==!loop)v.loop=!loop
 const key=[r.kind,duration,start,length,loop,clipRanges.has(r.kind),automatic,notice,!!searchJob].join('/')
 if(key===rangePaint)return
 rangePaint=key
 const seconds=s=>s.toFixed(2)+' s'
 $('rangeTitle').textContent=r.manual?'Playback range':'Analysis range'
 $('rangeLength').textContent=seconds(length)
 const label=notice?'Check':automatic?'Auto':''
 $('interval').textContent=(label?label+' · ':'')+seconds(start)+' to '+seconds(end)+(loop?' · Loop':'')
 findButton.hidden=duration<2
 findButton.textContent=searchJob?'Cancel search':'Find steady range'
 $('rangeReset').disabled=!clipRanges.has(r.kind)
 $('inTime').textContent=seconds(start);$('outTime').textContent=seconds(end)
 $('loopLabel').textContent=loop?'Loop on':'Loop range'
 $('rangeLoop').setAttribute?.('aria-pressed',String(loop))
 const trackEl=$('rangeTrack')
 // Leave a minimum 44 px grip between the two 44 px handles even on long clips.
 function inset(seconds){
  const f=duration>length?seconds/(duration-length):0
  return 'min('+seconds/duration*100+'%, calc('+f*100+'% - '+f*44+'px))'
 }
 trackEl.style?.setProperty('--from',inset(start))
 trackEl.style?.setProperty('--to',inset(duration-end))
 function slider(id,value,low,high,label){
  const el=$(id)
  for(const [k,a] of Object.entries({min:low,max:high,now:value,text:label}))
   el.setAttribute?.('aria-value'+k,typeof a==='number'?a.toFixed(3):a)
 }
 slider('rangeStart',start,Math.max(0,end-max),end-min,seconds(start))
 slider('rangeEnd',end,start+min,Math.min(duration,start+max),seconds(end))
 slider('rangeBand',start,0,duration-length,seconds(start)+' to '+seconds(end))
 $('rangeHint').textContent=notice?'No reliable interval found. Check the loop or trim manually.':
  automatic?'Selected by camera quality. Check the loop. Drag to adjust or reset for the original preset.':
  duration>60?'Search samples 12 sections. Drag to adjust.':duration<=min?'Full clip selected.':
  'Drag ends to trim or center to move.'+(r.manual?'':' Max '+Number(max.toFixed(2))+' s.')
}
function adjustRange(r,part,time,mark=false){
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
 const t=clamp(time,0,r.duration)
 let {start,end,min,max}=r
 if(part==='move'){
  start=clamp(t,0,r.duration-r.length);end=start+r.length
 }else if(part==='start'){
  if(mark)end=clamp(end,t+min,Math.min(r.duration,t+max))
  end=Math.min(end,r.duration)
  start=clamp(t,Math.max(0,end-max),end-min)
 }else{
  if(mark)start=Math.max(0,clamp(start,Math.max(0,t-max),t-min))
  end=clamp(t,start+min,Math.min(r.duration,start+max))
 }
 return {start,length:end-start,loop:!!r.loop}
}
function sampleCount(kind,length,fps){
 const count=length*fps
 return kind==='lv'||kind==='rv'?Math.floor(count+1e-8):Math.ceil(count-1e-8)
}
function applyRange(next,part,preset){
 if(busy||$('clipRange').inert||!url||stream)return
 const old=scanRange(),kind=old.kind
 stopSearch();rangeNotices.delete(kind)
 if(preset!==undefined){if(preset)longScans.add(kind);else longScans.delete(kind)}
 if(next)clipRanges.set(kind,next)
 else clipRanges.delete(kind)
 const r=scanRange()
 const changed=Math.abs(old.start-r.start)>1e-7||Math.abs(old.end-r.end)>1e-7
 v.pause();stopFollow();active=''
 if(changed)clearRangeResults(kind)
 if(chamber==='lv'&&track&&r.loop){track.loop=false;wallControls()}
 // The upper endpoint is exclusive. Preview the last sampled instant.
 const fps=kind==='rv'?12:kind==='atria'?24:kind==='plax'?15:50
 v.currentTime=part==='end'?r.start+Math.max(0,sampleCount(kind,r.length,fps)-1)/fps:r.start
 render()
}
function initRange(){
 findButton=searchButton()
 const rail=$('rangeRail'),line=$('rangeTrack')
 const parts={rangeStart:'start',rangeEnd:'end',rangeBand:'move'}
 function point(e){
  const box=line.getBoundingClientRect()
  return {x:e.clientX-box.left,width:box.width}
 }
 rail.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||rangeDrag||$('clipRange').inert)return
  const {x,width}=point(e)
  if(!width)return
  const r=scanRange(),part=parts[e.target.id]||'move'
  rangeDrag={...r,part,id:e.pointerId,x,width,jump:!parts[e.target.id]}
  rail.setPointerCapture?.(e.pointerId)
 }
 function slide(e,finish){
  const p=rangeDrag
  if(!p||p.id!==e.pointerId)return
  const {x,width}=point(e)
  if(width!==p.width||p.kind!==rangeKind()){rangeDrag=null;return}
  if(!p.moved&&Math.abs(x-p.x)<3&&!(p.jump&&finish))return
  p.moved=true
  const origin=p.part==='end'?p.end:p.start
  // Account for the minimum grip width. Limit trim sensitivity on long clips.
  const scale=p.part==='move'?Math.max(p.duration/width,(p.duration-p.length)/(width-44)):Math.min(.05,p.duration/width)
  const time=p.jump?x/width*p.duration-p.length/2:origin+(x-p.x)*scale
  applyRange(adjustRange(p,p.part,Math.round(time*100)/100),p.part)
 }
 rail.onpointermove=e=>slide(e,false)
 rail.onpointerup=e=>{if(rangeDrag?.id===e.pointerId){slide(e,true);rangeDrag=null}}
 rail.onlostpointercapture=rail.onpointercancel=e=>{if(rangeDrag?.id===e.pointerId)rangeDrag=null}
 for(const [id,part] of Object.entries(parts))$(id).onkeydown=e=>{
  const r=scanRange(),at=part==='end'?r.end:r.start
  const delta={ArrowLeft:-.02,ArrowRight:.02,ArrowUp:.02,ArrowDown:-.02,PageUp:.5,PageDown:-.5,Home:-Infinity,End:Infinity}[e.key]
  if(delta===undefined)return
  e.preventDefault();applyRange(adjustRange(r,part,at+delta),part)
 }
 $('markIn').onclick=()=>applyRange(adjustRange(scanRange(),'start',v.currentTime,true),'start')
 $('markOut').onclick=()=>applyRange(adjustRange(scanRange(),'end',v.currentTime,true),'end')
 $('rangeReset').onclick=()=>applyRange(null,'start')
 $('rangeLoop').onclick=()=>{
  if(track)track.previewBeat=null
  if(busy||!url||stream||$('clipRange').inert)return
  stopSearch()
  const r=scanRange()
  clipRanges.set(r.kind,{...clipRanges.get(r.kind),start:r.start,length:r.length,loop:!r.loop})
  if(chamber==='lv'&&track?.on){track.loop=false;wallControls()}
  render()
  if(!r.loop){
   v.currentTime=r.start
   if(v.paused)$('play').onclick()
   else follow()
  }
 }
}

let track=null,refresh=null,mediaTime=null
function stopFollow(){
 if(refresh!==null){
  if(v.requestVideoFrameCallback)v.cancelVideoFrameCallback(refresh)
  else cancelAnimationFrame(refresh)
 }
 refresh=mediaTime=null
}
function clearTrack(){
 track?.extra?.close()
 $('extraInfo').textContent=''
 stopFollow()
 if(track){v.playbackRate=1;study.cine=null}
 track=null;renderMap();$('wallReview').hidden=true;$('wallStatus').textContent=''
}
function wallControls(){
 $('extraPlayer').hidden=!!track.sax||!track.previewBox||v.duration<=track.end-track.start+.02
 $('fullTrace').textContent=track.extra?'Stop full trace':'Trace full clip'
 const on=track.on
 $('edgeBox').hidden=!!track.sax||!track.count
 $('edgeHint').hidden=$('edgeBox').hidden||!$('edgeToggle').checked||!on
 motionPanel()
 $('wallLoop').textContent=(track.motion||track.bounds?.[track.review]?.nextEd)&&$('motionPanel').open?(track.sax?'Loop pair':'Loop beat'):'Loop scan'
 $('walls').textContent=on?'Hide border':'Show border'
 $('wallButtons').hidden=!track.count
 $('wallLoop').disabled=$('wallSpeed').disabled=!on
 $('wallLoop').setAttribute?.('aria-pressed',String(on&&track.loop&&!loopingRange()))
 $('wallSpeed').textContent=(on?track.rate:1)+'x speed'
}
function markWall(){
 if(track){track.displayFrame=null;track.areaChange=null}
 if(!track||busy)return
 const status=$('wallStatus')
 const time=mediaTime??v.currentTime
 // A presented frame spans samples at or after its timestamp. Paused seeks use the nearest sample.
 const sample=(time-track.start)/track.step
 const j=Math.min(track.T-1,mediaTime===null?Math.round(sample):Math.ceil(sample-1e-5))
 const outside=time>=track.end||time<track.start-(mediaTime===null?0:.05)
 const frame=outside?null:track.frames[Math.max(0,j)]
 const blocked=active||scaling||drawing||picking||v.seeking
 const extra=outside&&track.extra,idx=extra?Math.round(time/extra.dt):-1
 const preview=extra&&extra.paths.get(idx)
 if(preview&&track.on&&!blocked){
  const scale=1/fit().scale
  ctx.save();ctx.lineWidth=2*scale;ctx.strokeStyle=preview.partial?'#ffca75':'#64dcff'
  ctx.beginPath();for(const p of preview.path)ctx.lineTo(...p);ctx.stroke()
  drawBase(ctx,preview,null,1,1,1.4*scale);ctx.restore()
 }
 const message=!track.count?'No usable LV border. Try a clearer loop.':
  !track.on?'LV border hidden':blocked?'Review paused':extra?preview?'Wall preview · Outside EF interval':extra.paths.has(idx)?'Preview withheld · Outside EF interval':'Preparing wall · Outside EF interval':outside?'Outside analyzed interval':
  !frame?'Border withheld':track.sax?('SAX · '+track.motion.series.filter(s=>Number.isFinite(s[Math.max(0,j)])).length+'/'+track.motion.names.length+' tracked'):frame.partial?'Partial LV border · check base':'LV border · valve buffer'
 const phase=frame&&track.labels.get(j)
 const warning=track.glare?'Glare possible · ':track.red?'Check trace · ':''
 status.textContent=(frame&&track.on&&!blocked?warning:'')+message+(track.on&&!blocked&&!outside?' · '+(phase?phase+' · ':'')+(Math.max(0,j)+1)+' / '+track.T+' samples':'')
 status.classList.toggle('caution',track.on&&(track.red||!frame||frame.partial))
 if(track.on)motionCursor(outside||blocked?-1:Math.max(0,j))
 if(!track.on||!frame||blocked)return
 track.displayFrame=Math.max(0,j)
 const k=1/fit().scale
 if(!track.sax){
  const pair=viewer.wide&&motionForSample(track,j)
  const ref=pair&&track.frames[pair.ed]
  const area=ref&&compareCavity([ref],frame)
  if(area)track.areaChange=100*(1-area.area/area.first)
  drawBase(ctx,frame,area?.base,1,1,1.4*k)
 }
 ctx.save();ctx.lineWidth=2*k;ctx.lineJoin=ctx.lineCap='round'
 if(!track.sax&&frame.edges&&$('edgeToggle').checked){
  const [left]=frame.ends
  ctx.beginPath();for(const [x,y] of frame.path)ctx.lineTo(x,y)
  ctx.strokeStyle='#f0ffff';ctx.stroke()
  PocketEdges.draw(ctx,frame.edges,i=>frame.path[i<=20?left-i:left+41-i],3*k)
  ctx.restore();return
 }
 if(paintSegments(frame,Math.max(0,j),k)){
  if(track.hinges)drawHinges(frame.hinges,ctx,k)
  ctx.restore();return
 }
 ctx.strokeStyle=track.red||frame.partial?'#ffca75':'#50ffcf'
 ctx.beginPath()
 const pieces=frame.path?[frame.path]:frame.pieces
 for(const [i,piece] of pieces.entries()){
  if(!piece||track.sax&&track.motion.series[i].at(-1)===null)continue
  ctx.moveTo(...piece[0])
  for(const [x,y] of piece)ctx.lineTo(x,y)
 }
 ctx.stroke()
 if(track.hinges)drawHinges(frame.hinges,ctx,k)
 // The guide is separate from the measured wall segments.
 ctx.restore()
}
// Full screen follows the presented sample, not the phase at which the user
// entered full screen. Only show measurements that belong to this source.
function syncMeasurements(){
 const visible=viewer.readings!==false&&viewer.overlay&&!stream&&!!url&&!busy
 $('railStats').hidden=!!stream||!url
 $('railStats').setAttribute?.('aria-pressed',String(viewer.readings!==false))
 $('wideSummary').hidden=!visible
 if(!visible){$('wideSegments').hidden=true;return}
 const ef=$('wideEF'),tab=$('lvValue')
 const a4=plane==='a4c',manual=volumeMode()?valueFor('lv'):''
 const auto=a4&&rawLV&&!manual
 const grade=auto?tab.className:''
 const label={green:'Consistent',yellow:'Limited',red:'Unreliable'}
 ef.textContent=plane==='plax'?$('plaxValue').textContent:manual?'EF '+manual:auto?rawLV.text:''
 ef.className=grade
 $('wideGrade').className=grade
 $('wideGrade').textContent=manual?'Manual':[label[grade],auto&&rawLV.prompt].filter(Boolean).join(' · ')
 const other=[]
 if(a4||plane==='psax')for(const name of modes){
  if($(name).hidden||name==='lv'&&a4)continue
  const value=valueFor(name)
  if(value)other.push(name.toUpperCase()+(isAreaName(name)?' ':' FAC ')+value+(name==='rv'&&rvLimited()?' · Low confidence':''))
 }
 function isAreaName(name){return name==='la'||name==='ra'}
 $('wideOther').textContent=other.join(' · ')
 const j=track?.displayFrame
 const showTrack=chamber==='lv'&&track?.on&&Number.isInteger(j)&&!scaling&&!v.seeking
 const liveMotion=showTrack?motionForSample(track,j):null
 if(liveMotion)track.lastStats={motion:liveMotion,index:j,area:track.areaChange}
 const saved=chamber==='lv'&&track?.on?track.lastStats:null
 const motion=liveMotion||saved?.motion||track?.motion
 const sample=liveMotion?j:saved?.index??motion?.es
 const held=!liveMotion&&!!saved
 const reference=!liveMotion&&!saved&&!!motion
 const offset=motion&&Number.isInteger(sample)?sample-motion.ed:-1
 let volumes=''
 if(a4&&chamber==='lv'&&!scaling&&scaleCommitted&&pxPerCm>0&&!quad){
  if(manual){
   const ed=measure(study.lv.ed.points,true)/pxPerCm**3,es=measure(study.lv.es.points,true)/pxPerCm**3
   volumes=formatVolume({ed,es,sv:ed-es},'Manual')
  }else if(measuredLV&&volumeKey?.source===measuredLV&&volumeKey.scale===pxPerCm){
   const i=Number.isInteger(sample)?measuredLV.r.beats.findIndex((b,k,list)=>sample>=b.ed&&sample<(b.nextEd??list[k+1]?.ed??b.es+1)):-1
   const row=volumeKey.rows[i<0?track?.review:i]
   if(row)volumes=formatVolume(row,(i<0||reference?'Selected beat ':held?'Last beat ':'Beat ')+row.number)
  }
 }
 function formatVolume(r,title){
  return title+(r.limited?' · Low confidence':'')+' · SV '+r.sv.toFixed(1)+' mL · EDV '+r.ed.toFixed(1)+' · ESV '+r.es.toFixed(1)+' mL'
 }
 $('wideVolume').textContent=volumes
 const area=held?saved.area:track?.areaChange
 $('wideArea').textContent=chamber==='lv'&&track?.on&&!track.sax?
  (held?'Last area change ':'LV area change ')+(Number.isFinite(area)?area.toFixed(0)+'%':'—'):''
 const display=chamber==='lv'&&track?.on&&!!motion&&!scaling&&!active
 $('wideSegments').hidden=!display
 if(!display)return
 $('segmentHeading').textContent=reference?'Selected beat · ES · % of '+motion.unit:held?'Last tracked · '+(track.start+sample*track.step).toFixed(2)+' s · % of '+motion.unit:'Segment motion · % of '+motion.unit
 for(let i=0;i<6;i++){
  const item=$('wideSeg'+i)
  item.hidden=i>=motion.series.length
  if(item.hidden)continue
  const index=track.flip?i^1:i,value=motion.series[i][offset]
  const text=Number.isFinite(value)?(value>=.05?'+':'')+(Math.abs(value)<.05?0:value).toFixed(1)+'%':'—'
  item.textContent=motion.ids[index]+' '+motion.names[index]+' '+text+(motion.partial?.[i]?'*':'')
  if(item.style)item.style.color=motionColors[i]
 }
}
function checkLoop(){
 if(busy||v.paused||v.seeking||stream)return
 if(track?.previewBeat&&lv&&track.on){
  const {ed,es,nextEd}=track.previewBeat
  const from=motionTime(ed),to=motionTime(nextEd??es+1)
  if(v.currentTime<from-.001||v.currentTime>=to){mediaTime=null;v.currentTime=from}
  return
 }
 if(loopingRange()){
  const {start,end}=scanRange()
  if(v.currentTime<start-.001||v.currentTime>=end){mediaTime=null;v.currentTime=start}
  return
 }
 if(isAtrium())return atrialLoop()
 if(!track?.on||!track.loop)return
 const m=$('motionPanel').open&&(track.motion||track.bounds?.[track.review])
 const start=m?motionTime(m.ed):track.start,end=m?motionTime(m.nextEd??track.bounds?.[track.review]?.nextEd??m.es+1):track.end
 if(v.currentTime<start-.001||v.currentTime>=end){
  mediaTime=null;v.currentTime=start
 }
}
function follow(){
 if(refresh!==null||!(loopingRange()||atrialCine()?.on||track?.on)||v.paused||v.ended||busy)return
 checkLoop()
 const tick=(_,frame)=>{
  refresh=null
  if(!(loopingRange()||atrialCine()?.on||track?.on)||v.paused||busy)return
  mediaTime=frame?.mediaTime??null
  checkLoop()
  if(!atrialCine()?.on&&!track?.on){syncRail();follow();return}
  ctx.clearRect(0,0,c.width,c.height)
  if(lv){preview();cornersPreview()}
  if(isAtrium())drawAtrialReview(mediaTime??v.currentTime)
  else markWall()
  syncRail();follow()
 }
 refresh=v.requestVideoFrameCallback?v.requestVideoFrameCallback(tick):requestAnimationFrame(tick)
}
function keepTrace(r,glare=false,images){
 resetZoom()
 const frames=[],labels=new Map(),start=analysis.start,T=r.T,wall=r.wall
 let count=0
 for(const b of r.beats)if(!b.flag){labels.set(b.ed,'ED');labels.set(b.es,'ES')}
 if(wall)for(let j=0;j<T;j++){
  const depth=wall.valid[j]
  if(!depth)continue
  const p=wall.points.subarray(j*84,j*84+84),path=[]
  const image=images.subarray(j*12544,(j+1)*12544)
  const prev=frames[j-1]?.landmarks
  const landmarks=prev&&image.every((x,i)=>x===images[(j-1)*12544+i])?prev:mitralHinges(p,image,prev)
  const hinges=landmarks.map(h=>h&&analysis.plan.point(h.point,0,analysis.shifts[j]))
  const ends=apicalLimits(p,depth,image,landmarks)
  if(!ends)continue
  for(let i=ends[0];i>=-ends[1];i--){
   const index=i<0?41+i:i
   path.push(analysis.plan.point(p,index,analysis.shifts[j]))
  }
  if(!path.every(([x,y])=>x>=0&&x<v.videoWidth&&y>=0&&y<v.videoHeight))continue
  const center=analysis.plan.point(p,41,analysis.shifts[j]).map((v,i)=>(v+path[ends[0]][i])/2)
  const edges=PocketEdges.classify(p,image)
  for(let i=1;i<=18;i++){
   if(i>ends[0])edges[i]=null
   if(i>ends[1])edges[41-i]=null
  }
  frames[j]={path,center,ends,landmarks,hinges,edges,pieces:apicalPieces(path,ends),profile:apicalProfile(p,ends),partial:depth===19||Math.min(...ends)<17};count++
 }
 track=study.cine={previewBox:analysis.previewBox,step:.02,total:r.beats.length,review:r.first,selected:null,frames,count,labels,start,glare,red:r.grade==='red',end:start+T/50,T,on:count>0,loop:!clipRanges.has('lv'),rate:1}
 track.bounds=r.beats.map(({ed,es,nextEd})=>({ed,es,nextEd}))
 track.rate=.5
 if(track.on)v.playbackRate=track.rate
 track.pairs=r.beats.map(b=>apicalMotion(track,b))
 track.included=r.beats.map(b=>!b.flag)
 wallControls()
}
$('edgeToggle').onchange=()=>{if(track){wallControls();render()}}
$('walls').onclick=()=>{
 if(!track?.count||busy)return
 track.on=!track.on
 if(track.on){active='';scaling=false}
 else{stopFollow();v.playbackRate=1}
 if(track.on)v.playbackRate=track.rate
 wallControls();render();follow()
}
$('wallLoop').onclick=()=>{
 if(track)track.previewBeat=null
 if(!track?.on)return
 const saved=clipRanges.get(rangeKind())
 track.loop=loopingRange()||!track.loop
 if(saved)saved.loop=false
 wallControls();showRange(true);checkLoop()
}
$('wallSpeed').onclick=()=>{
 if(!track?.on)return
 track.rate=track.rate===1 ? .5 : track.rate===.5 ? .25 : 1
 v.playbackRate=track.rate;wallControls()
}
v.addEventListener('play',follow)
v.addEventListener('timeupdate',checkLoop)
v.addEventListener('seeking',()=>{mediaTime=null})
v.addEventListener('pause',stopFollow)
// A seek or a rapid pause/play can cancel the pending frame callback.
v.addEventListener('playing',follow)
v.addEventListener('seeked',follow)
$('suggest').onclick=async()=>{clearQuad();$('proc').textContent='';
 if(stream||!v.videoWidth||!Number.isFinite(v.duration)||v.duration<1){$('light').textContent='Record or open a clip of at least one second first.';return}
 v.pause();active='';drawing=false;anchor=null;spots=[];$('crop').textContent='Crop sector';resetAI();lock(true)
 const token=runId,origin=v.currentTime,w=v.videoWidth,h=v.videoHeight
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true}),frames=[]
 try{
  const selection=clipRanges.has('lv')?scanRange('lv'):null
  for(let t=0;t<12;t++){
   $('trackinfo').textContent='Checking motion '+(t+1)+' / 12'
   await moveTo(selection?selection.start+t*selection.length/12:t*Math.min(v.duration,2)/12)
   if(token!==runId)return
   const px=frame(g,{x:0,y:0,w,h}),f=new Uint8Array(12544)
   for(let j=0;j<f.length;j++)f[j]=(px[4*j]+px[4*j+1]+px[4*j+2])/3
   frames.push(f)
  }
  await moveTo(origin)
  if(token!==runId)return
  region=motionBox(frames,w,h)
  $('trackinfo').textContent=region?'Preview crop applied. Play the loop to check the entire sector, apex and annulus before analysis. Use Full frame to undo.':'No clear crop found. Full frame selected. You can crop manually.'
 }catch(e){if(token===runId)$('trackinfo').textContent='Motion check failed. Use a manual crop.'}
 finally{if(token===runId){lock(false);render()}}
}

function clearZone(){
 clearInterval(monitor);region=null;anchor=null;drawing=false;spots=[]
 $('light').textContent='';$('crop').textContent='Crop sector'
}
function preview(){
 const z=zone()
 if(!z.w||!z.h)return
 ctx.save()
 if(region&&lv){
  ctx.fillStyle='rgba(0,0,0,.68)'
  ctx.beginPath();ctx.rect(0,0,c.width,c.height);ctx.rect(z.x,z.y,z.w,z.h);ctx.fill('evenodd')
  ctx.strokeStyle='#65dfc9';ctx.lineWidth=2/fit().scale;ctx.strokeRect(z.x,z.y,z.w,z.h)
 }
 if(anchor){
  ctx.fillStyle='#65dfc9';ctx.beginPath();ctx.arc(anchor.x,anchor.y,6/fit().scale,0,7);ctx.fill()
 }
 const {k,dx,dy}=square(z.w,z.h)
 ctx.strokeStyle='#ffad42';ctx.lineWidth=2/fit().scale
 for(const box of spots)ctx.strokeRect(z.x+(box.x0-dx)/k,z.y+(box.y0-dy)/k,(box.x1-box.x0+1)/k,(box.y1-box.y0+1)/k)
 ctx.restore()
}
// Camera guidance uses the preview thumbnail only. These checks describe the
// capture, never the view, tissue visibility, or suitability for measurement.
const cameraHints={
 wait:'Checking framing', glare:'Possible glare · Adjust lighting',
 contrast:'Low contrast · Check exposure', still:'Check that the loop is playing',
 shake:'Hold the phone steady', edge:'Step back to fit the sector',
 center:'Center the sector', small:'Move closer to the screen',
 steady:'Steady · Check the full sector', paused:'Check camera feed'
}

// Test a common translation across multiple parts of the screen. Local
// changes inside a beating heart alone are poor evidence of camera motion.
function cameraShift(prev,now,x0,y0,x1,y1){
 const points=[[],[],[],[]]
 for(let y=y0+5;y<y1-5;y+=2)for(let x=x0+5;x<x1-5;x+=2){
  const i=y*112+x
  if(Math.max(Math.abs(prev[i-1]-prev[i+1]),Math.abs(prev[i-112]-prev[i+112]))>=24)
   points[+(x>=56)+2*(y>=56)].push(i)
 }
 // Keep a noisy or detailed frame from making the search expensive.
 const regions=points.filter(p=>p.length>=5).map(p=>{
  if(p.length<=48)return p
  return Array.from({length:48},(_,i)=>p[Math.floor(i*p.length/48)])
 })
 if(regions.length<2)return false
 const cost=(p,dx,dy)=>{
  let sum=0
  for(const i of p){
   const j=i+112*dy+dx,x=i%112+dx
   const outside=x<x0||x>=x1||j<y0*112||j>=y1*112
   sum+=outside?60:Math.min(60,Math.abs(prev[i]-now[j]))
  }
  return sum/p.length
 }
 const base=regions.map(p=>cost(p,0,0))
 if(base.filter(n=>n>14).length<2)return false
 const total=base.reduce((a,b)=>a+b,0)
 for(let y=-12;y<=12;y++)for(let x=-12;x<=12;x++){
  if(x*x+y*y<4)continue
  let votes=0,sum=0
  for(let j=0;j<regions.length&&sum<total*.7;j++){
   const score=cost(regions[j],x,y)
   if(base[j]>14&&score<base[j]*.60)votes++
   sum+=score
  }
  if(votes>=2&&sum<total*.7)return true
 }
 return false
}

// Project changing pixels onto each axis, excluding the square padding.
// Static machine labels and depth ticks should not enlarge the moving region.
function cameraCheck(prev,now,w,h,glare){
 if(glare)return 'glare'
 const {dx,dy}=square(w,h),x0=Math.ceil(dx),y0=Math.ceil(dy),x1=112-x0,y1=112-y0
 const W=x1-x0,H=y1-y0,N=W*H
 if(Math.min(W,H)<12)return 'paused'
 const cols=new Uint16Array(112),rows=new Uint16Array(112)
 let changed=0,sum=0,squares=0,lo=255,hi=0
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*112+x,value=now[i]
  sum+=value;squares+=value*value
  lo=Math.min(lo,value);hi=Math.max(hi,value)
  if(prev&&Math.abs(value-prev[i])>=16){
   cols[x]++;rows[y]++;changed++
  }
 }
 // Small bright sectors on black have low whole-frame variance.
 if(hi-lo<54||squares/N-(sum/N)**2<16)return 'contrast'
 if(!prev)return 'wait'
 if(changed<Math.max(10,N*.0015))return 'still'
 if(cameraShift(prev,now,x0,y0,x1,y1))return 'shake'
 function extent(counts,start,end){
  let lo=start,hi=end-1,a=0,b=0
  while(a+counts[lo]<=changed*.02)a+=counts[lo++]
  while(b+counts[hi]<=changed*.02)b+=counts[hi--]
  return [lo-start,hi-start]
 }
 const [l,r]=extent(cols,x0,x1),[t,b]=extent(rows,y0,y1)
 if(l<=1||t<=1||r>=W-2||b>=H-2)return 'edge'
 if(Math.abs(l+r+1-W)>.32*W||Math.abs(t+b+1-H)>.32*H)return 'center'
 if(Math.max(r-l+1,b-t+1)<.32*Math.min(W,H))return 'small'
 return 'steady'
}

// The recording uses raw observations, never the smoothed display state.
function cameraObserver(){
 let prior=null,last=-1,width=0,height=0
 return (pixels,w,h,time)=>{
  const stalled=!pixels||!Number.isFinite(time)||time===last
  if(stalled||time<last||time-last>1||w!==width||h!==height)prior=null
  last=time;width=w;height=h
  if(stalled)return 'paused'
  const now=gray(pixels),key=cameraCheck(prior,now,w,h,hotspots(pixels).length>0)
  prior=now
  return key
 }
}
// One readable instruction. A single dropped frame, a bouncing detector or
// a change in video time cannot erase a warning. Mode changes reset immediately.
function cameraCue(){
 let shown='wait',since=-Infinity,matched=-Infinity,pending='',count=0
 return (next,now)=>{
  count=next===pending?count+1:1;pending=next
  if(next===shown){matched=now;return shown}
  const required=next==='steady'||next==='paused'?3:2
  if(next!=='wait'&&count>=required&&(shown==='steady'||now-since>=3000)){
   shown=next;matched=since=now
  }else if(now-matched>=5000){
   shown='wait';since=-Infinity
  }
  return shown
 }
}
function cameraGuide(){
 const observe=cameraObserver(),display=cameraCue()
 return (px,w,h,t,now=performance.now())=>display(observe(px,w,h,t),now)
}

const recordingSeconds=10
// Intervals are in source seconds. Only reward observed moving content.
// Missing samples, frozen loops, glare and shake earn no time. Prefer the
// longer allowed window if its coverage is similar. Never inspect EF or FAC.
function steadyRange(samples,duration,limit){
 if(!(duration>=2&&Number.isFinite(duration))||samples.length<4)return null
 const longest=Math.min(duration,limit)
 let best=null
 for(const length of new Set([longest,Math.min(2,longest)])){
  let left=0
  const span=duration-length
  const starts=[0,...samples.map(s=>s.t).filter(t=>t>0&&t<span),span]
  for(const start of starts){
   while(left+1<samples.length&&samples[left+1].t<=start)left++
   let covered=0,clean=0,bad=0
   for(let j=left+1;j<samples.length;j++){
    const a=samples[j-1].t,{t,key}=samples[j]
    if(a>=start+length)break
    const dt=Math.min(start+length,t)-Math.max(start,a)
    if(dt<=0||t-a>.65)continue
    covered+=dt
    if(key==='steady')clean+=dt
    else if(key==='center'||key==='small')clean+=dt*.5
    else bad+=dt
   }
   if(covered<.82*length||clean<.72*length||bad>.12*length)continue
   const score=(clean-bad)/length+.05*length/longest
   const offset=Math.abs(start-span/2)
   if(!best||score>best.score+1e-6||Math.abs(score-best.score)<=1e-6&&offset<best.offset)
    best={start,length,score,offset}
  }
 }
 return best&&{start:best.start,length:best.length,auto:true}
}

let previewGuide=null
function positionCameraHint(resized=false){
 if(!previewGuide||!stream||rec||worker)return
 if(viewer.wide){
  const text=$('source').textContent+'   /   '+(viewer.box?.zoom||1).toFixed(1)+'x'
  if($('viewInfo').textContent!==text)$('viewInfo').textContent=text
 }
 // On a short phone, bring the cue into view once on open or rotation.
 // Keep Stop camera reachable. A change of instructions never scrolls.
 if(resized&&viewer.box&&!viewer.wide){
  const extra=$('source').getBoundingClientRect().bottom-window.innerHeight+4
  const room=$('cam').getBoundingClientRect().top-4
  if(extra>0&&room>0)window.scrollBy(0,Math.min(extra,room))
  else if(room<0&&extra<0)window.scrollBy(0,Math.max(extra,room))
 }
}
function showCameraHint(key){
 const line=$('source'),hint=cameraHints[key]
 if(line.textContent===hint)return positionCameraHint()
 line.classList.toggle('yellow',key!=='wait'&&key!=='steady')
 line.textContent=hint
 positionCameraHint()
}
function cameraMode(preview){
 if(preview===!!previewGuide)return
 const line=$('source')
 line.classList.toggle('rating',preview)
 if(preview){
  previewGuide=cameraGuide()
  line.setAttribute('role','status')
  showCameraHint('wait')
 }else{
  previewGuide=null
  line.removeAttribute('role')
  line.classList.toggle('yellow',false)
  line.textContent=!stream?'':rec?'Stop camera discards this clip.':
   'Center a deidentified A4C. Stop camera discards the live session.'
 }
}
function watch(){
 clearInterval(monitor)
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true})
 let glareUntil=0
 function checkLight(){
  if(stream){
   if((!previewGuide&&!capture)||document.hidden)return
   const w=v.videoWidth,h=v.videoHeight
   let pixels=null
   if(w&&h&&!v.paused&&v.readyState>=2&&!v.seeking){
    try{pixels=frame(g,zone())}catch{} // A readback failure must never block recording.
   }
   if(capture&&rec?.state==='recording'){
    const t=(performance.now()-recordStart)/1000
    capture.samples.push({t,key:capture.observe(pixels,w,h,v.currentTime)})
   }else if(previewGuide)showCameraHint(previewGuide(pixels,w,h,v.currentTime))
   return
  }
  if(document.hidden||v.readyState<2||v.seeking||$('screen').inert||drawing||!v.videoWidth)return
  spots=hotspots(frame(g,zone()))
  // Keep the message readable without drawing stale boxes on a later frame.
  if(spots.length)glareUntil=performance.now()+3000
  const note=!lv?'':performance.now()<glareUntil?'Possible glare. Check reflections.':region?'Crop active. Confirm the entire LV stays visible.':''
  if($('light').textContent!==note)$('light').textContent=note
  render()
 }
 checkLight();monitor=setInterval(checkLight,350)
}
$('monitorCrop').onclick=()=>{
 if(!v.videoWidth||stream||busy||scaling)return
 v.pause();clearQuad();resetAI();active='';anchor=null;drawing=false;spots=[]
 region=PocketDepth.monitorBox(v.videoWidth,v.videoHeight)
 $('crop').textContent='Crop sector'
 $('trackinfo').textContent='Centered 4:3 analysis. Check that the apex and both walls fit inside. Use Full frame to undo.'
 render()
}
$('crop').onclick=()=>{clearQuad();$('proc').textContent='';
 if(!v.videoWidth||stream){$('light').textContent='Record or open a clip before cropping.';return}
 v.pause();active='';resetAI();spots=[];anchor=null;drawing=!drawing
 $('crop').textContent=drawing?'Cancel crop':'Crop sector'
 $('light').textContent=drawing?'Tap the upper left, then lower right of the whole ultrasound sector. Keep the apex and valve plane.':''
 render()
}
$('uncrop').onclick=()=>{clearQuad();$('proc').textContent='';region=null;anchor=null;drawing=false;spots=[];$('crop').textContent='Crop sector';resetAI();render()}
function mark(x,y){
 if(x<0||y<0||x>c.width||y>c.height)return
 if(!anchor){anchor={x,y};render();return}
 if(x-anchor.x<c.width*.2||y-anchor.y<c.height*.2){anchor=null;$('light').textContent='Too small. Tap upper left, then lower right.';render();return}
 region={x:anchor.x,y:anchor.y,w:x-anchor.x,h:y-anchor.y}
 anchor=null;drawing=false;$('crop').textContent='Crop sector';render()
}

let traces={},active='',lv=true,url='',stream,rec,epoch=0
let worker=null,liveURL='',loopTick=0,ageTick=0,recordTick=0,recordStart=0,pending=false,busy=false
let corners=[],picking=false,quad=null,analysis=null
function tools(){
 const live=!!stream,recording=rec?.state==='recording',clip=!!url&&!!v.videoWidth
 cameraMode(live&&!rec&&!worker)
 $('cam').textContent=live||pending?'Stop camera':'Camera'
 $('cam').classList.toggle('stop',live||pending)
 $('play').textContent=live?(recording?'Finish recording':'Record '+recordingSeconds+' s'):v.paused?'Play':'Pause'
 $('play').disabled=busy||(!live&&!clip)||!!worker||!!rec&&!recording
 $('startBorder').hidden=!live||!!rec||!!worker&&!borderLive
 $('startBorder').classList.toggle('stop',borderLive)
 $('startBorder').textContent=borderLive?'Stop wall':'Live wall'
 $('borderStatus').hidden=!borderLive
 $('time').hidden=live&&!recording
 $('startLive').hidden=!live||!!rec||borderLive
 $('startLive').classList.toggle('stop',!!worker);$('startLive').textContent=worker?'Stop live EF':'Live A4C EF'
 if(!lv||!clip)$('windowPicker').hidden=true
 else if($('windowRows').childElementCount||track&&!track.sax)$('windowPicker').hidden=false
 $('windowPicker').inert=busy;window.clipReview?.position()
 $('wallReview').hidden=!clip||chamber!=='lv'||!track;$('wallReview').inert=busy
 $('timeline').hidden=!clip
 $('bar').hidden=!clip
 showRange(clip)
 $('time').textContent=live?(recording?Math.min(recordingSeconds,(performance.now()-recordStart)/1000).toFixed(1)+' / '+recordingSeconds+' s':'Preview'):clip?v.currentTime.toFixed(2)+' s':''
 $('empty').hidden=live||!!url
 $('screen').hidden=!live&&!url
 $('options').hidden=!clip;$('plane').hidden=!clip;$('plane').disabled=busy;$('longScan').disabled=busy||$('clipRange').inert;$('scanChoice').hidden=!clip||plane!=='a4c'||rangeKind().endsWith('-manual')
 $('quick').hidden=!clip;$('mmodeOpen').hidden=!clip;$('mmodeOpen').disabled=busy
 $('clipTitle').hidden=!url
 $('analyze').disabled=busy||!clip||rvSaving||!!terminateJob
 $('manual').hidden=!clip;$('chambers').hidden=!clip||plane==='plax';$('timeline').hidden=!clip
 $('livepanel').hidden=!worker||borderLive
 $('clearAll').hidden=!url&&!live&&!pending
 $('play').hidden=!live&&!url
 $('savePlax').disabled=$('saveRV').disabled=!localCache||busy||live||rvSaving
 if(localCache)$('verify').disabled=busy||live||rvSaving||!!terminateJob
 $('bar').value=clip?v.currentTime:0
}
function clearLiveReadout(){
 $('wallKey').hidden=true
 $('areaMeter').hidden=true
 $('waitingBadge').hidden=!worker
 $('waitingBadge').textContent=borderLive?'Finding the wall…':'Waiting for a fresh EF window…'
 $('liveReadout').hidden=true
 for(const id of ['liveLabel','liveNumber','liveAge'])$(id).textContent=''
}
function stopLive(){clearLiveReadout();$('waitingBadge').hidden=true;meterFor('progress',null,'');
 worker?.terminate();worker=null
 if(borderLive){viewer.live=null;resetZoom()}
 borderLive=false;$('liveView').hidden=true;$('liveView').width=1;$('borderStatus').textContent=''
 if(liveURL)URL.revokeObjectURL(liveURL)
 liveURL='';clearInterval(loopTick);clearInterval(ageTick)
 for(const id of ['liveEF','quality','age','progress'])$(id).textContent=''
 $('still').width=1;$('still').hidden=true;tools();layoutViewer()
}
function liveFailure(message){stopLive();$('msg').textContent=message+' Try recording.'}
function liveStill(a,b,pair){
 const canvas=$('still');canvas.hidden=false;canvas.width=450;canvas.height=224
 const g=canvas.getContext('2d')
 for(const [side,frame,p,color] of [[0,a,pair.pointsED,'#65dfc9'],[226,b,pair.pointsES,'#ffba62']]){
  const img=g.createImageData(112,112)
  for(let i=0;i<frame.length;i++){const t=frame[i];img.data.set([t,t,t,255],4*i)}
  const t=document.createElement('canvas');t.width=t.height=112;t.getContext('2d').putImageData(img,0,0)
  g.drawImage(t,side,0,224,224);g.strokeStyle=color;g.lineWidth=1.5;g.beginPath()
  const phase=side?'ES':'ED',arc=PocketEdges.arc(pair,phase)
  for(const i of arc)g.lineTo(side+2*(p[2*i]-.5),2*(112.5-p[2*i+1]))
  g.stroke()
  PocketEdges.closePhase(g,pair,phase,i=>[side+2*(p[2*i]-.5),2*(112.5-p[2*i+1])],1.5)
  g.fillStyle=color;g.font='14px system-ui'
  g.fillText(phase+(arc.length===41?'':arc.length?' · partial':' · no line'),side+7,18)
 }
}
// FrameTracer normally reads +/-480 ms at 80 ms intervals. At the live
// boundary use the newest frame for future slots, just as at clip end.
function previewStack(history){
 const data=new Uint8Array(13*12544),end=history.at(-1).t
 let j=0
 for(let i=0;i<13;i++){
  const t=end+80*(i-6)
  while(j+1<history.length&&Math.abs(history[j+1].t-t)<=Math.abs(history[j].t-t))j++
  data.set(history[j].a,i*12544)
 }
 return data
}
function previewContour(p,depth,image,z,w,h,prev){
 if(!depth)return null
 const landmarks=mitralHinges(p,image,prev)
 const ends=apicalLimits(p,depth,image,landmarks)
 if(!ends)return null
 const sq=square(z.w,z.h),path=[]
 for(let k=ends[0];k>=-ends[1];k--){
  const [x,y]=sq.map(p,k<0?41+k:k)
  if(!(x+z.x>=0&&x+z.x<w&&y+z.y>=0&&y+z.y<h))return null
  path.push([x+z.x,y+z.y])
 }
 // Weak but bilateral image support can produce a warning-only preview.
 // Invalid geometry, missing walls and frozen or saturated feeds still stop it.
 const evidence=[]
 for(const side of [0,1]){
  let supported=0
  for(let k=4;k<=14;k++){
   const i=2*(side?41-k:k),other=82-i
   const dx=p[i]-p[other],dy=p[i+1]-p[other+1],length=Math.hypot(dx,dy)
   const at=r=>{
    const x=Math.round(p[i]-1+dx*r/length),y=Math.round(112-p[i+1]-dy*r/length)
    return x>=0&&x<112&&y>=0&&y<112?image[y*112+x]:NaN
   }
   if((at(2)+at(3)-at(-2)-at(-3))/2>7)supported++
  }
  evidence.push(supported)
 }
 if(Math.min(...evidence)<1||evidence[0]+evidence[1]<4)return null
 const weak=Math.min(...evidence)<3
 return {path,ends,landmarks,weak,partial:weak||Math.min(...ends)<17||depth<20}
}
let borderLive=false
// Thirteen frames 80 ms apart around each of three moments, as FrameTracer reads
// them. Same search as recorded clips, so landscape and portrait both work.
const scoutFrames=26
function scoutStacks(n){
 return [.25,.5,.75].map(f=>Array.from({length:13},(_,j)=>Math.max(0,Math.min(n-1,Math.round(f*(n-1))+j-6))))
}
// With the LV framed, only glare over the cavity matters. High gain saturates
// the septum, base and near field, which must not read as a reflection.
function coreGlare(px){
 const core=new Uint8ClampedArray(px)
 for(let i=0;i<12544;i++){const x=i%112,y=(i-x)/112;if(x<40||x>=72||y<32||y>=72)core.fill(0,4*i,4*i+3)}
 return hotspots(core)
}
function beginBorder(){
 if(terminateJob||rvSaving){$('msg').textContent='Wait for model verification.';return}
 const w=worker=new Worker('./worker.js')
 borderLive=true
 const cavity=liveCavity(),readout=areaReadout(),walls=liveWalls()
 const canvas=$('liveView'),status=$('borderStatus')
 const tmp=document.createElement('canvas'),source=document.createElement('canvas')
 tmp.width=tmp.height=112
 const input=tmp.getContext('2d',{willReadFrequently:true}),capture=source.getContext('2d')
 const finder=document.createElement('canvas'),look=finder.getContext('2d',{willReadFrequently:true})
 const g=canvas.getContext('2d')
 let ready=false,job=null,history=[],stamp=-1,seq=0,prior=null,shown=-Infinity
 let z,W,H,next=0,frozen=0,recheck=0,lastNotice='',limitedUntil=0
 let framed=false,scout=null,finding=0,seen=0
 function clear(reason){
  cavity.reset();readout.reset();clearLiveReadout();lastNotice='';limitedUntil=0
  canvas.hidden=true;prior=null;status.textContent=reason;liveRegion(null);layoutViewer()
 }
 function reset(reason){
  // Keep a located LV through a brief interruption. It is searched for again
  // when nothing has been traced for three seconds.
  history=[];seq++;frozen=0;if(!framed)z=null;fps=0;walls.reset();clear(reason)
 }
 $('msg').textContent='';spots=[];$('light').textContent='';render()
 clear('Loading the A4C wall model on this device...')
 w.onerror=()=>{if(worker===w)liveFailure('Wall preview unavailable.')}
 w.onmessage=({data:d})=>{
  if(worker!==w)return
  if(d.type==='error'){liveFailure(d.message);return}
  if(d.type==='ready'){ready=true;clear('Center the A4C view. Hold steady.');return}
  if(d.result&&finding){
   finding=0;scout=null;seen=performance.now()
   if(W!==v.videoWidth||H!==v.videoHeight)return
   const {box}=d.result,k=Math.max(W,H)/Math.min(448,Math.max(W,H))
   framed=!!box
   if(box)z={x:box.x*k,y:box.y*k,w:box.side*k,h:box.side*k}
   else{
    z={x:0,y:0,w:W,h:H}
    if(H>1.2*W){const {x,y,side}=readSector().box;z={x,y,w:side,h:side}}
   }
   reset(framed?'LV found. Hold steady.':'LV not located. Center the A4C view.');return
  }
  if(d.type!=='border'||!job)return
  const current=job;job=null
  const now=performance.now(),lag=now-current.t
  if(d.seq!==seq||d.seq!==current.seq||document.hidden||!stream)return
  if(lag>400||W!==v.videoWidth||H!==v.videoHeight){clear('Preview delayed. Try recording.');return}
  const result=previewContour(d.points,d.depth,current.a,z,W,H,prior)
  if(!result){
   // Bridge a single brief dropout with the previous matched snapshot,
   // never by painting its line on a different camera frame.
   if(!canvas.hidden&&now-shown<280&&d.depth){
    $('liveLabel').textContent='Last frame · Low confidence'
    $('liveReadout').className='area warning'
    status.textContent='Last frame · Checking LV border'
    lastNotice='';limitedUntil=now+600
    return
   }
   clear('No supported border. Center both LV walls.');return
  }
  prior=result.landmarks
  if(canvas.width!==source.width||canvas.height!==source.height){canvas.width=source.width;canvas.height=source.height}
  // The inference source and border are presented together, never on a
  // newer heartbeat. Only one source snapshot can be in flight.
  g.drawImage(source,0,0)
  const s=source.width/W
  const moved=walls.add(d.points,result.ends,current.a,current.t)
  g.lineJoin=g.lineCap='round'
  if(result.partial)limitedUntil=now+600
  const limited=now<limitedUntil
  const measured=!!moved?.some(x=>x!==null)
  if(measured)drawWalls(g,result,moved,s,source.height/H,Math.max(4,Math.min(canvas.width,canvas.height)/85))
  else{
   g.beginPath()
   for(const [x,y] of result.path)g.lineTo(x*s,y*source.height/H)
   g.setLineDash(result.weak?[5,4]:[])
   g.strokeStyle=limited?'#ffca75':'#50ffcf'
   g.lineWidth=Math.max(2,Math.min(canvas.width,canvas.height)/175);g.stroke()
   g.setLineDash([])
  }
  // No area number while a mid wall is unclear. It would measure the haze.
  const area=cavity.add(result,current.t),change=framed&&!(moved&&moved[2]!==null&&moved[3]!==null)?null:area
  if(!measured||moved[2]!==null&&moved[3]!==null)drawBase(g,result,change?.base,s,source.height/H,Math.max(1.5,canvas.width/280))
  if(change){
   $('liveReadout').className=limited?'area warning':'area'
   $('liveLabel').textContent=limited?'LV area · Low confidence':'LV area change'
   // Pace the headline while the bar still follows each supported frame.
   $('liveNumber').textContent=readout.update(change.percent,current.t).toFixed(0)+'%'
   $('liveAge').textContent='Recent peak change · Not EF'
   $('areaMeter').hidden=false
   $('areaFill').style.width=change.percent+'%'
   $('waitingBadge').hidden=true;$('liveReadout').hidden=false
  }else{
   readout.reset();clearLiveReadout()
   $('waitingBadge').textContent=limited?'Low confidence · Check wall':'Tracking wall…'
  }
  $('wallKey').hidden=!measured
  canvas.hidden=false
  shown=seen=current.t;liveRegion(result.path)
  const message=limited?'Low confidence · Check both walls':'Tracking LV wall · Teaching only'
  if(lastNotice!==message){status.textContent=message;lastNotice=message}
  layoutViewer()
 }
 function collect(){
  if(worker!==w||!ready)return
  const now=performance.now()
  if(!canvas.hidden&&now-shown>450)clear('Waiting for a fresh frame...')
  if(finding){if(now-finding>30000)liveFailure('Wall preview timed out.');return}
  if(job&&now-job.t>4000){liveFailure('Wall preview timed out.');return}
  if(now<recheck||document.hidden||v.readyState<2||!v.videoWidth||!v.videoHeight||v.currentTime===stamp)return
  stamp=v.currentTime
  if(history.length&&(now-history.at(-1).t>220||W!==v.videoWidth||H!==v.videoHeight))reset('Camera changed. Hold still.')
  W=v.videoWidth;H=v.videoHeight
  if(z&&now-seen>3000&&!job){z=null;framed=false}
  if(!z){
   const scale=Math.min(1,448/Math.max(W,H)),sw=Math.round(W*scale),sh=Math.round(H*scale)
   if(!scout||scout.w!==sw||scout.h!==sh){
    scout={w:sw,h:sh,n:0,at:-Infinity,data:new Uint8Array(scoutFrames*sw*sh)}
    clear('Finding the LV. Hold steady...')
   }
   if(now-scout.at<75)return
   if(now-scout.at>400)scout.n=0
   scout.at=now
   finder.width=sw;finder.height=sh
   look.drawImage(v,0,0,sw,sh)
   scout.data.set(gray(look.getImageData(0,0,sw,sh).data),scout.n++*sw*sh)
   if(scout.n<scoutFrames)return
   finding=now
   w.postMessage({type:'frametracer',data:scout.data,w:sw,h:sh,stacks:scoutStacks(scoutFrames)},[scout.data.buffer])
   return
  }
  const px=frame(input,z),a=gray(px)
  if((framed?coreGlare(px):hotspots(px)).length){recheck=now+250;reset('Glare detected. Reposition the camera.');return}
  let lo=255,hi=0,change=0
  const prev=history.at(-1)?.a
  for(let i=0;i<a.length;i+=4){
   hi=Math.max(hi,a[i]);lo=Math.min(lo,a[i])
   if(prev)change+=Math.abs(a[i]-prev[i])
  }
  if(hi-lo<22||change>3136*24){recheck=now+150;reset('Recenter the ultrasound sector.');return}
  if(frozen&&now-frozen>350&&change<=3136*.5){reset('Waiting for motion...');return}
  if(change>3136*.5)frozen=now
  history.push({a,t:now})
  while(history.length>1&&history[1].t<now-480)history.shift()
  if(history.length<4||now-history[0].t<350||job||now<next)return
  if(!frozen||now-frozen>350){clear('Waiting for motion...');return}
  // Capture the same video frame used above before returning to the event loop.
  const scale=Math.min(1,960/Math.max(W,H))
  if(source.width!==Math.round(W*scale)||source.height!==Math.round(H*scale)){
   source.width=Math.round(W*scale);source.height=Math.round(H*scale)
  }
  capture.drawImage(v,0,0,source.width,source.height)
  const data=previewStack(history)
  job={seq:++seq,t:now,a};next=now+65
  w.postMessage({type:'border',data,seq,framed},[data.buffer])
 }
 sendAssets(w,null,'frametracer').catch(e=>{if(worker===w)liveFailure(e.message)})
 loopTick=setInterval(()=>{try{collect()}catch{if(worker===w)liveFailure('Camera frame unavailable.')}},25)
 tools()
}
$('startBorder').onclick=()=>{
 if(borderLive)return stopLive()
 if(worker||!stream||rec)return
 try{beginBorder()}catch{liveFailure('Cannot start the wall preview.')}
}
function beginLive(){
 if(terminateJob||rvSaving){$('msg').textContent='Wait for model verification.';return}
 const w=worker=new Worker('./worker.js')
 let frames=[],running=false,ready=false,finished=null,invalid=0,lastTime=-1,previousEnd=-Infinity,seq=0
 clearLiveReadout()
 let prior=null,recovering=false,received=null,previousOnly=false
 const windowExpiry=15000,resetGap=180,pauseLimit=500
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true})
 $('msg').textContent='';meterFor('progress',null,'Loading local models...')
 function invalidate(reason){
  if(!frames.length)meterFor('progress',0,'Waiting for a steady view')
  finished=received=null;recovering=previousOnly=false;clearLiveReadout()
  $('liveEF').className='red';$('liveEF').textContent='EF unavailable'
  lightFor('quality','red',reason);$('still').hidden=true;$('age').textContent=''
 }
 // A dropped frame must not mix two acquisition windows. Keep only the
 // dated, completed result while the same camera catches up.
 function checkGap(now){
  if(!prior||now-prior.t<=resetGap)return
  if(frames.length){
   frames=[];seq++;invalid=0
   recovering=true
   age()
   meterFor('progress',0,'Collecting fresh frames')
  }
  if(now-prior.t>pauseLimit){
   prior=null
   invalidate('Camera paused. Hold still.')
  }
 }
 w.onerror=e=>{if(worker===w)liveFailure('Live worker unavailable.')}
 w.onmessage=({data:d})=>{
  if(worker!==w)return
  if(d.type==='error'){liveFailure(d.message);return}
  if(d.type==='ready'){ready=true;meterFor('progress',0,'Collecting 3 s of A4C...');return}
  if(d.type==='progress'){if(d.seq===seq)inferMeter('progress',d.stage,d.f,d.count,d.total);return}
  checkGap(performance.now())
  running=false;meterFor('progress',100,d.reason?'Window checked · EF unavailable':'Window complete')
  if(d.seq!==seq){meterFor('progress',0,'Collecting fresh frames');return}
  if(d.incomplete&&finished!==null&&performance.now()-finished<=windowExpiry){
   recovering=true;age()
   meterFor('progress',0,'Waiting for a complete beat')
   return
  }
  if(d.reason){invalidate(d.reason);return}
  if(!Number.isFinite(d.ef)||d.ef<=0||d.ef>=100||!Number.isFinite(d.end)||/blank|frozen/i.test(d.detail||'')){
   invalidate('Invalid live estimate.');return
  }
  if(performance.now()-d.end>windowExpiry){invalidate('Processing delay exceeds 15 s. Use recorded review.');return}
  finished=d.end;recovering=previousOnly=false;received=null
  const number=d.ef.toFixed(1)+'%'
  $('liveEF').textContent='EF '+number
  lightFor('quality',d.grade,d.detail);$('liveEF').className=d.grade
  if(d.pair)liveStill(d.a,d.b,d.pair);else $('still').hidden=true
  // Flagged results remain visible for teaching but cannot bridge expiry.
  if(d.pair&&['green','yellow'].includes(d.grade)){
   received=performance.now()
   $('liveLabel').textContent=d.grade==='yellow'?'Limited agreement':'Research only'
   $('liveNumber').textContent='EF '+number
   $('liveReadout').className=d.grade==='yellow'?'limited':''
  }else{
   $('liveLabel').textContent='Unreliable · Raw'
   $('liveNumber').textContent='EF '+number
   $('liveReadout').className='warning'
  }
  $('waitingBadge').hidden=true;$('liveReadout').hidden=false
  age()
 }
 function age(){
  if(worker!==w||finished===null)return
  const now=performance.now(),elapsed=now-finished
  // Inference time counts against the live window. Only bridge the immediately
  // following update, explicitly as history, for at most 15 s after receipt.
  if(elapsed>windowExpiry){
   const updating=running&&!recovering&&previousEnd>finished&&now-previousEnd<=windowExpiry
   if(!updating||received===null||now-received>windowExpiry){invalidate('Estimate expired.');return}
   if(!previousOnly){
    previousOnly=true
    $('liveReadout').className='previous'
    $('liveLabel').textContent='Previous · Not live'
    $('liveEF').className='previous'
    $('liveEF').textContent='Previous '+$('liveNumber').textContent
    $('still').hidden=true
   }
  }
  const since=(elapsed/1000).toFixed(1)+' s ago'
  const status=recovering?'Reacquiring':running?'Updating':'Last window'
  $('age').textContent=(previousOnly?'Not live · ':'')+status+' · Window ended '+since
  $('liveAge').textContent=status+' · '+since
 }
 ageTick=setInterval(age,250)
 function collect(){
  if(worker!==w)return
  const now=performance.now(),stamp=v.currentTime
  checkGap(now)
  if(v.readyState<2||!v.videoWidth||!v.videoHeight||stamp===lastTime)return
  lastTime=stamp
  const px=frame(g,{x:0,y:0,w:v.videoWidth,h:v.videoHeight})
  const a=gray(px)
  if(prior){
   let change=0
   for(let i=0;i<a.length;i+=4)change+=Math.abs(a[i]-prior.a[i])
   if(change>3136*24||v.videoWidth!==prior.width||v.videoHeight!==prior.height){
    frames=[];seq++;invalid=0;invalidate('Scene changed. Hold steady.')
   }
  }
  prior={t:now,a,width:v.videoWidth,height:v.videoHeight}
  invalid=hotspots(px).length?invalid+1:0
  frames.push({t:now,a,glare:invalid>=3})
  while(frames.length>1&&frames[1].t<now-3000)frames.shift()
  if(ready&&!running&&now-frames[0].t<2980){
   const elapsed=(now-frames[0].t)/1000
   meterFor('progress',20*elapsed/3,'Collecting '+elapsed.toFixed(1)+' / 3.0 s')
  }
  if(!ready||running||frames.length<45||now-frames[0].t<2980||now-previousEnd<1200)return
  const data=new Uint8Array(150*12544)
  let j=0
  for(let i=0;i<150;i++){
   const t=now-2980+20*i
   while(j+1<frames.length&&Math.abs(frames[j+1].t-t)<Math.abs(frames[j].t-t))j++
   data.set(frames[j].a,i*12544)
  }
  running=true;recovering=false;previousEnd=now;age();meterFor('progress',20,'Tracing frames 0 / 150')
  w.postMessage({type:'infer',data,end:now,seq,glare:frames.some(x=>x.glare)},[data.buffer])
 }
 sendAssets(w).catch(e=>{if(worker===w)liveFailure(e.message)})
 loopTick=setInterval(collect,25);tools()
}
$('startLive').onclick=()=>{
 if(borderLive)return
 if(worker)return stopLive()
 if(!stream||rec)return
 try{beginLive()}catch(e){liveFailure(e.message)}
}
$('cam').onclick=async()=>{
 if(stream||pending){release();return}
 release();pending=true;tools();const id=epoch
 try{
 const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
 if(id!==epoch){feed.getTracks().forEach(t=>t.stop());return}
 stream=feed;pending=false;v.srcObject=feed;bar.disabled=true;tools()
 feed.getVideoTracks()[0]?.addEventListener('ended',()=>{if(id===epoch)release()})
 await v.play()
 }catch{if(id===epoch){release();$('msg').textContent='Camera unavailable. Check Safari permissions or open a clip.'}}
}
function finishCapture(){
 clearInterval(recordTick)
 if(capture)capture.elapsed=(performance.now()-recordStart)/1000
 rec.stop();tools()
}
$('play').onclick=async()=>{
 if(stream){
  if(worker)return
  if(rec){if(rec.state==='recording')finishCapture();return}
  try{
   const id=epoch,chunks=[],r=rec=new MediaRecorder(stream)
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   r.onstop=()=>{if(id===epoch){if(chunks.length)load(new Blob(chunks,{type:r.mimeType}),capture);else{release();$('msg').textContent='No video recorded.'}}}
   r.onerror=()=>{if(id===epoch){release();$('msg').textContent='Recording interrupted.'}}
   r.start();recordStart=performance.now()
   capture={samples:[],observe:cameraObserver()};tools()
   recordTick=setInterval(()=>{if(rec===r){tools();if(performance.now()-recordStart>=recordingSeconds*1000&&r.state==='recording')finishCapture()}},100)
  }catch{release();$('msg').textContent='Recording unavailable. Open a local clip.'}
 }else if(v.paused&&url&&!busy){
  saxMarks=null;active='';scaling=false
  const clip=url
  $('msg').textContent=''
  if(v.ended||v.currentTime>=v.duration)v.currentTime=loopingRange()?scanRange().start:0
  try{await v.play()}
  catch(e){
   if(clip===url&&e.name!=='AbortError')$('msg').textContent='Playback failed. Tap Play again or try H.264 MP4.'
  }
 }else if(!busy)v.pause()
}
function invalidateOptions(){
 resetAI();render()
 $('proc').textContent='Settings changed. Analyze again to update the result.'
}
function clearQuad(){
 picking=false;corners=[];quad=null;$('align').textContent='Mark corners'
}
function cornersPreview(){
 if(!corners.length)return
 ctx.save();ctx.strokeStyle=ctx.fillStyle='#ffbd66';ctx.lineWidth=2/fit().scale
 ctx.beginPath()
 for(const p of corners)ctx.lineTo(p.x,p.y)
 if(quad)ctx.closePath()
 ctx.stroke()
 for(const p of corners){ctx.beginPath();ctx.arc(p.x,p.y,4/fit().scale,0,7);ctx.fill()}
 ctx.restore()
}
function addCorner(x,y){
 if(x<0||y<0||x>c.width||y>c.height)return
 corners.push({x,y});render()
 if(corners.length<4){$('proc').textContent='Tap '+['','top right','bottom right','bottom left'][corners.length]+'.';return}
 try{
  project(corners)
  if(corners.some((a,i)=>Math.hypot(a.x-corners[(i+1)%4].x,a.y-corners[(i+1)%4].y)<Math.min(c.width,c.height)*.18))throw Error('Rectangle too small.')
  quad=corners.slice();picking=false;$('align').textContent='Remove correction'
  $('proc').textContent='Perspective set. Check the selected aspect ratio matches the actual image rectangle.'
 }catch(e){clearQuad();$('proc').textContent=e.message}
 render()
}
$('align').onclick=async()=>{
 if(picking||quad){clearQuad();invalidateOptions();return}
 if(!url||busy)return
 resetAI();active='';region=null;drawing=false;anchor=null;$('crop').textContent='Crop sector'
 const id=runId
 v.pause()
 try{await moveTo(0);if(runId!==id)return
 picking=true;$('align').textContent='Cancel corners'
 $('proc').textContent='On the first frame tap top left, top right, bottom right, then bottom left of the rectangular image. Use its true width / height.'
 render()}catch(e){$('proc').textContent=e.message}
}
for(const name of ['stabilize','denoise','autoClean','aspect','phoneCrop'])$(name).onchange=invalidateOptions
function pipeline(z){
 const stabilize=$('stabilize').checked,filter=$('denoise').checked
 const plan=perspectivePlane(z,quad,+$('aspect').value)
 const shifts=[]
 const temp=document.createElement('canvas');temp.width=temp.height=224
 const g=temp.getContext('2d',{willReadFrequently:true})
 const full=document.createElement('canvas')
 const scale=Math.min(1,448/Math.max(v.videoWidth,v.videoHeight))
 full.width=Math.round(v.videoWidth*scale);full.height=Math.round(v.videoHeight*scale)
 const fg=full.getContext('2d',{willReadFrequently:true})
 let ref,points,maxShift=0,missed=0
 const input=(target)=>{
  let shift=[0,0]
  if(stabilize){
   g.drawImage(v,0,0,224,224)
   const raw=gray(g.getImageData(0,0,224,224).data)
   if(!ref){ref=raw;points=landmarks(ref)}
   let offset=translate(ref,raw,points)
   if(!offset){offset=[0,0];missed++}
   maxShift=Math.max(maxShift,Math.hypot(...offset))
   shift=[offset[0]*v.videoWidth/224,offset[1]*v.videoHeight/224]
  }
  shifts.push(shift)
  if(!quad){
   const moved={...z,x:z.x+shift[0],y:z.y+shift[1]}
   return frame(target,moved)
  }
  fg.drawImage(v,0,0,full.width,full.height)
  const sx=full.width/v.videoWidth,sy=full.height/v.videoHeight
  const scaled={...plan,map:(a,b)=>{const [x,y]=plan.map(a,b);return [x*sx,y*sy]}}
  return samplePlane(fg.getImageData(0,0,full.width,full.height).data,full.width,full.height,scaled,[shift[0]*sx,shift[1]*sy])
 }
 return {input,filter,shifts,plan,missed:()=>missed,describe:()=>[stabilize?'Translation up to '+(maxShift/2.24).toFixed(1)+'%':null,quad?'Perspective corrected':null,filter?'Adaptive smoothing':null].filter(Boolean).join(' · ')||'No image filters'}
}

function reset(){resetAI();clearStudy();lock(false);render()}
function fit(){
 const rect=c.getBoundingClientRect(),W=rect.width||c.clientWidth,H=rect.height||c.clientHeight
 const scale=Math.min(W/c.width,H/c.height)||1
 return {scale,x:(W-c.width*scale)/2,y:(H-c.height*scale)/2}
}
function render(){
 const resizeCue=stream&&(!viewer.box||resizedViewport($('viewport')))
 layoutViewer()
 ctx.clearRect(0,0,c.width,c.height)
 if(lv){preview();cornersPreview();markWall()}else if(plane==='a4c'&&chamber==='rv')rvPreview();else framePreview()
 if(track?.sax&&chamber==='lv')markWall()
 paintTrace();renderStudy()
 const show=!!url&&!stream&&plane==='a4c'&&chamber==='lv'&&!scaling&&!active&&!busy
 const manual=show&&valueFor('lv')
 const grade=manual?'':$('lvValue').className
 $('traceBadge').hidden=!show||!manual&&!rawLV
 $('traceEF').textContent=!show?'':manual?'EF '+manual:rawLV?.text||''
 $('traceEF').className=grade
 $('traceGrade').className=grade
 $('traceGrade').textContent=manual?'Manual':[({red:'Unreliable',yellow:'Limited',green:'Consistent'})[grade],show&&rawLV?.prompt].filter(Boolean).join(' · ')
 drawAtrialReview(v.currentTime);saxControls();tools();syncRail()
 if(previewGuide)positionCameraHint(resizeCue)
}
function release(){
 window.clipReview?.reset()
 studies.a4c?.cine?.extra?.close()
 $('edgeToggle').checked=false
 stopSearch();capture=pendingCapture=rangeSamples=null;rangeNotices.clear()
 $('clipMenu').open=true;$('trim').open=false
 clipRanges.clear();longScans.clear();rangeDrag=null;rangePaint='';cinema(false);resetZoom();clearStudyMap();pending=false;clearInterval(recordTick);stopLive();clearQuad();clearZone();$('proc').textContent='';$('stabilize').checked=$('denoise').checked=false;
 epoch++;if(rec?.state==='recording')rec.stop();rec=null
 stream?.getTracks().forEach(t=>t.stop());stream=null
 v.pause();v.srcObject=null;v.removeAttribute('src');v.load()
 if(url)URL.revokeObjectURL(url);url='';$('file').value='';$('source').textContent='';$('msg').textContent=''
 bar.disabled=false;reset()
}
function load(blob,timing=null){
 release();pendingCapture=timing;$('clipMenu').open=false;v.src=url=URL.createObjectURL(blob)
 $('source').textContent=''
 lv=true;$('lv').classList.toggle('on',true);$('rv').classList.toggle('on',false)
 view.selectedIndex=0;v.loop=true;render()
}
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0])}
$('clearAll').onclick=release
v.onerror=()=>{if(v.getAttribute('src'))$('msg').textContent='Cannot decode clip. Try H.264 MP4.'}
v.onloadeddata=async()=>{
 c.width=v.videoWidth;c.height=v.videoHeight;watch()
 if(!stream&&v.duration===Infinity)v.currentTime=1e7
 adoptCapture()
 render()
}
v.ondurationchange=()=>{if(Number.isFinite(v.duration)){bar.max=v.duration;if(v.currentTime>v.duration)v.currentTime=0;adoptCapture();showRange(!!url&&!!v.videoWidth)}}
for(const event of ['play','pause','seeked','timeupdate','seeking'])v.addEventListener(event,render)
function seek(x){if(!stream&&v.src){if(track)track.previewBeat=null;saxMarks=null;v.pause();scaling=false;active='';v.currentTime=Math.max(0,Math.min(x,+bar.max));render()}}
bar.oninput=()=>seek(+bar.value)
$('prev').onclick=()=>seek(v.currentTime-.02)
$('next').onclick=()=>seek(v.currentTime+.02)
initMotion();initStudy();initViewer();initRange()
document.onvisibilitychange=()=>{if(document.hidden&&(pending||stream))release()}
window.onpagehide=release
v.onended=()=>{
 if(!stream&&url&&!busy&&(v.loop||loopingRange())){
  v.currentTime=loopingRange()?scanRange().start:0
  if(v.paused)$('play').onclick()
 }
}
render()
async function offlineCheck(){
 const label=$('offline'),btn=$('verify'),bar=$('saveBar'),meter=$('meter'),sw=navigator.serviceWorker
 btn.disabled=true;bar.hidden=false;bar.removeAttribute('value')
 const home=new URL('./',location.href).href
 const message=({data:d})=>{
  if(d?.kind!=='pe-save'||d.home!==home)return
  label.textContent=d.label;bar.hidden=false;bar.value=Math.floor(100*d.done/d.total)
  meter.textContent=bar.value+'% · '+(d.done/1e6).toFixed(1)+' / '+(d.total/1e6).toFixed(1)+' MB'
 }
 const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches
 try{
  if(!sw||!window.isSecureContext)throw Error('Open the HTTPS address in Safari.')
  sw.addEventListener('message',message)
  let reg=await sw.getRegistration(home)
  if(!reg||reg.scope!==home||!reg.active)reg=await sw.register('./sw.js',{updateViaCache:'none'})
  function offer(){
   if(!reg.waiting||!reg.active)return
   const b=$('update')
   b.hidden=false
   b.onclick=()=>{
    if(stream||busy||url||terminateJob||rvSaving){$('msg').textContent='Discard the current clip or stop the camera before updating.';return}
    if(!reg.waiting)return location.reload()
    sw.addEventListener('controllerchange',()=>location.reload(),{once:true})
    reg.waiting.postMessage('activate')
   }
  }
  function watch(){
   const w=reg.installing
   w?.addEventListener('statechange',()=>{
    if(w.state==='installed'&&reg.active){setTimeout(offer,50);meter.textContent='Update downloaded'}
    if(w.state==='redundant'&&reg.active){label.textContent='Update interrupted. Current version kept.';$('modelSetup').open=true;$('setupState').textContent='Update interrupted'}
   })
  }
  reg.onupdatefound=watch;watch();offer()
  if(reg.active&&navigator.onLine)reg.update().catch(()=>{})
  const info=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Offline setup timed out.')),150000)
   const channel=new MessageChannel()
   channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)}
   const w=reg.installing
   w?.addEventListener('statechange',()=>{if(w.state==='redundant'&&!reg.active){clearTimeout(timer);reject(Error('Download incomplete.'))}})
   sw.ready.then(r=>r.active.postMessage('status',[channel.port2]))
  })
  const cache=await caches.open(info.key)
  for(const item of info.entries){
   if(!await cache.match(new URL(item.name,home).href))throw Error('Missing '+item.name)
  }
  localCache=cache;$('savePlax').disabled=$('saveRV').disabled=false;checkRV().catch(()=>{});checkRV('plax').catch(()=>{});files=info.entries.filter(x=>x.name.endsWith('.onnx')||x.name.startsWith('ort'))
  if(standalone)try{await navigator.storage?.persist?.()}catch{}
  bar.value=100;bar.hidden=true;meter.textContent=(info.all/1e6).toFixed(1)+' MB on device'
  label.textContent=standalone?'Ready offline':'Saved in this browser'
  $('installHint').hidden=standalone
  $('setupState').textContent='Saved'
  $('modelSetup').open=false
  btn.disabled=false
  btn.onclick=async()=>{
   if(busy||worker||terminateJob||rvSaving)return
   btn.disabled=true
   $('setupState').textContent='Verifying LV...'
   try{
    label.textContent='Checking models...'
    const check=job(null);render();await check
    label.textContent='All 3 LV models ready';$('setupState').textContent='LV verified'
   }catch(e){
    label.textContent=e.message;$('setupState').textContent='Check failed';$('modelSetup').open=true
   }finally{btn.disabled=false;render()}
  }
  offer()
 }catch(e){
  $('setupState').textContent='Setup incomplete';$('modelSetup').open=true
  bar.hidden=true;meter.textContent='Connect and retry.'
  label.textContent=e.message
  btn.disabled=false;btn.textContent='Retry setup';btn.onclick=()=>location.reload()
 }
}
if(interrupted)$('msg').textContent="Last analysis interrupted during "+interrupted+". Try a shorter clip."
offlineCheck()
