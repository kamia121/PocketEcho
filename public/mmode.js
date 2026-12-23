// Anatomical M-mode for teaching. One line across a wall, followed through the
// clip and shown against time. It reads the picture and uses no traced border.
const PocketMMode=(()=>{
 const step=.04
 // Average three neighbors across the line to calm speckle, never along it.
 function sampleLine(image,w,h,a,b,n,dx=0,dy=0){
  const out=new Uint8Array(n),L=Math.hypot(b[0]-a[0],b[1]-a[1])||1
  const px=-(b[1]-a[1])/L,py=(b[0]-a[0])/L
  for(let i=0;i<n;i++){
   const f=i/(n-1);let sum=0,count=0
   for(const o of [-1,0,1]){
    const x=a[0]+(b[0]-a[0])*f+o*px+dx,y=a[1]+(b[1]-a[1])*f+o*py+dy
    const j=Math.floor(x),k=Math.floor(y)
    if(j<0||k<0||j+1>=w||k+1>=h)continue
    const u=x-j,t=y-k,m=k*w+j
    sum+=(1-t)*((1-u)*image[m]+u*image[m+1])+t*((1-u)*image[m+w]+u*image[m+w+1]);count++
   }
   out[i]=count?sum/count:0
  }
  return out
 }
 // Each caliper is {t,a,b}: a time and two depths, as fractions of the strip.
 function thickening(d,s){
  if(!d||!s)return null
  const from=Math.abs(d.b-d.a),to=Math.abs(s.b-s.a)
  if(!(from>.01)||!(to>0))return null
  return {from,to,percent:100*(to-from)/from}
 }
 function grayOf(rgba){
  const a=new Uint8Array(rgba.length/4)
  for(let i=0;i<a.length;i++)a[i]=(rgba[4*i]+rgba[4*i+1]+rgba[4*i+2])/3
  return a
 }
 return {step,sampleLine,thickening,grayOf}
})()
if(typeof document!=='undefined'&&document.getElementById('mmode'))(()=>{
 const box=$('mmode'),still=$('mmodeStill'),strip=$('mmodeStrip'),note=$('mmodeNote'),out=$('mmodeValue')
 let line=[],marks={d:null,s:null},phase='d',pending=null,rows=null,run=0,source='',home=0,drag=-1,frozen=null
 const g=still.getContext('2d'),q=strip.getContext('2d')
 function drawStill(){
  if(!frozen)return
  g.drawImage(frozen,0,0)
  const r=still.width/90
  g.lineWidth=r/2.5;g.strokeStyle='#ffde6b';g.fillStyle='#ffde6b'
  if(line.length===2){g.beginPath();g.moveTo(...line[0]);g.lineTo(...line[1]);g.stroke()}
  for(const p of line){g.beginPath();g.arc(...p,r,0,7);g.fill()}
  $('mmodeRun').disabled=line.length!==2||busy||Math.hypot(line[1][0]-line[0][0],line[1][1]-line[0][1])<still.width*.03
 }
 function drawStrip(){
  strip.hidden=!rows;$('mmodeTools').hidden=!rows
  if(!rows)return
  const n=rows[0].length,T=rows.length,tmp=document.createElement('canvas')
  tmp.width=T;tmp.height=n
  const img=tmp.getContext('2d').createImageData(T,n)
  rows.forEach((row,t)=>row.forEach((v,i)=>{const k=4*(i*T+t);img.data[k]=img.data[k+1]=img.data[k+2]=v;img.data[k+3]=255}))
  tmp.getContext('2d').putImageData(img,0,0)
  strip.width=720;strip.height=300
  q.imageSmoothingEnabled=true;q.drawImage(tmp,0,0,720,300)
  q.font='bold 16px system-ui'
  for(const [key,color,name] of [['d','#3ee2ff','Diastole'],['s','#ff9d5c','Systole']]){
   const m=marks[key]||(phase===key&&pending?{...pending,b:pending.a}:null)
   if(!m)continue
   const x=m.t*720,a=m.a*300,b=m.b*300
   q.strokeStyle=q.fillStyle=color;q.lineWidth=3
   q.beginPath();q.moveTo(x,a);q.lineTo(x,b);for(const y of [a,b]){q.moveTo(x-9,y);q.lineTo(x+9,y)}q.stroke()
   q.textAlign=x>620?'right':'left';q.fillText(name,x+(x>620?-12:12),Math.max(18,Math.min(a,b)-6))
  }
  $('mmodeD').setAttribute('aria-pressed',String(phase==='d'));$('mmodeS').setAttribute('aria-pressed',String(phase==='s'))
  const r=PocketMMode.thickening(marks.d,marks.s)
  out.textContent=r?'Thickness change '+(r.percent>0?'+':'')+r.percent.toFixed(0)+'% from diastole to systole':''
 }
 const place=(e,canvas)=>{const b=canvas.getBoundingClientRect();return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(x=>Math.max(0,Math.min(1,x)))}
 still.onpointerdown=e=>{
  if(busy)return
  const [x,y]=place(e,still),p=[x*still.width,y*still.height]
  const near=line.findIndex(a=>Math.hypot(a[0]-p[0],a[1]-p[1])<still.width*.05)
  if(near>=0)drag=near
  else if(line.length<2){line.push(p);drag=line.length-1}
  else{line=[p];drag=0}
  still.setPointerCapture?.(e.pointerId);rows=null;marks={d:null,s:null};pending=null;phase='d';out.textContent=''
  note.textContent=line.length<2?'Tap the other side of the wall.':'Drag either end. Keep the line square to the wall.'
  drawStill();drawStrip();e.preventDefault()
 }
 still.onpointermove=e=>{if(drag<0||busy)return;const [x,y]=place(e,still);line[drag]=[x*still.width,y*still.height];drawStill()}
 still.onpointerup=still.onpointercancel=()=>{drag=-1}
 strip.onpointerdown=e=>{
  if(!rows)return
  const [t,y]=place(e,strip)
  if(!pending)pending={t,a:y}
  else{marks[phase]={t:pending.t,a:pending.a,b:y};pending=null;if(phase==='d'&&!marks.s)phase='s'}
  note.textContent=pending?'Now tap the other border at the same moment.':
   marks.d&&marks.s?'Tap Diastole or Systole to measure again.':'Tap both borders of the wall in '+(phase==='d'?'diastole.':'systole.')
  drawStrip();e.preventDefault()
 }
 for(const [id,key] of [['mmodeD','d'],['mmodeS','s']])$(id).onclick=()=>{phase=key;marks[key]=null;pending=null;note.textContent='Tap the inner border, then the outer border.';drawStrip()}
 async function build(){
  const id=++run,W=still.width,H=still.height,span=Math.min(4,v.duration),start=Math.max(0,Math.min(home,v.duration-span))
  const count=Math.max(2,Math.floor((span-.02)/PocketMMode.step)),size=112,k=Math.max(W,H)/size
  const big=document.createElement('canvas'),small=document.createElement('canvas')
  big.width=W;big.height=H;small.width=small.height=size
  const b=big.getContext('2d',{willReadFrequently:true}),s=small.getContext('2d',{willReadFrequently:true})
  const next=[];let key=null,shift=[0,0],lost=0
  lock(true);$('mmodeRun').disabled=true
  try{
   for(let i=0;i<count;i++){
    await moveTo(start+i*PocketMMode.step)
    if(id!==run||v.src!==source)return
    b.drawImage(v,0,0,W,H)
    s.fillRect(0,0,size,size);s.drawImage(big,(size-W/k)/2,(size-H/k)/2,W/k,H/k)
    const view=PocketMMode.grayOf(s.getImageData(0,0,size,size).data)
    const found=key?pictureShift(key,view,shift):[0,0]
    key||=view
    if(found)shift=found;else lost++
    next.push(PocketMMode.sampleLine(PocketMMode.grayOf(b.getImageData(0,0,W,H).data),W,H,line[0],line[1],160,shift[0]*k,shift[1]*k))
    note.textContent='Reading frames '+(i+1)+' / '+count
   }
   rows=next;marks={d:null,s:null};pending=null;phase='d'
   note.textContent=(lost>count/10?'The picture moved too much to correct fully. ':'')+'Tap both borders of the wall in diastole.'
  }catch(e){if(id===run)note.textContent=e.message}
  finally{lock(false);if(id===run&&v.src===source)await moveTo(home).catch(()=>{});drawStill();drawStrip()}
 }
 $('mmodeRun').onclick=build
 $('mmodeOpen').onclick=()=>{
  if(busy||stream||!v.videoWidth)return
  v.pause();source=v.src;home=v.currentTime;line=[];rows=null;marks={d:null,s:null};pending=null;phase='d';out.textContent=''
  const f=Math.min(1,960/Math.max(v.videoWidth,v.videoHeight))
  still.width=Math.round(v.videoWidth*f);still.height=Math.round(v.videoHeight*f)
  frozen=document.createElement('canvas');frozen.width=still.width;frozen.height=still.height
  frozen.getContext('2d').drawImage(v,0,0,still.width,still.height)
  note.textContent='Tap one side of the wall, then the other.'
  box.showModal();drawStill();drawStrip()
 }
 $('mmodeClose').onclick=()=>box.close()
 box.addEventListener('close',()=>{run++;rows=frozen=null;still.width=strip.width=1})
})()
if(typeof module!=='undefined')module.exports=PocketMMode
