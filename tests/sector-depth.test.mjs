import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const code=fs.readFileSync(new URL('../public/chambers.js',import.meta.url),'utf8')
const sandbox=vm.createContext({location:{pathname:'/'}})
vm.runInContext(code,sandbox)
function fan(w,h,cx,cy,radius,half=.78,tilt=0){
 const p=new Uint8Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy),a=Math.atan2(dx,dy)
  let g=y<cy-12||y>cy+radius+7?10:32
  if(y>cy-44&&y<cy-14||y>cy+radius+10&&y<cy+radius+78)g=200
  if(Math.abs(a-tilt)<half&&r<radius)g=72+(x*73+y*31)%90
  if(r<radius*.7&&r>radius*.3&&Math.abs(a)<.31)g=36
  if(x>w*.94&&y>=cy&&y<cy+radius&&((y-cy)%33)<2)g=228
  p[y*w+x]=g
 }
 return p
}
test('fit the sides and the curved boundary despite menus, labels and internal dropout',()=>{
 for(const [w,h,x,y,r,a,t] of [[540,720,276,202,338,.78,0],[432,324,218,16,272,.69,0],[360,510,178,116,207,.75,.045]]){
  const img=fan(w,h,x,y,r,a,t),fit=sandbox.detectFan(img,w,h)
  assert.ok(fit,'full sector '+w)
  const span=Math.hypot(fit.a.x-fit.b.x,fit.a.y-fit.b.y)
  assert.ok(Math.abs(span/r-1)<.035,JSON.stringify(fit))
  assert.ok(Math.hypot(fit.a.x-x,fit.a.y-y)<r*.04)
  assert.ok(Math.abs(sandbox.depthState({...fit,w,h},19)*19/r-1)<.035)
 }
})
test('no fan from blank, noise, clipped arc or obscured origin',()=>{
 const w=360,h=450
 const blank=new Uint8Array(w*h)
 for(const p of [blank,blank.map((_,j)=>(j*997%239)),fan(w,h,180,230,249),fan(w,h,180,-42,226)]){
  assert.equal(sandbox.detectFan(p,w,h),null)
 }
})
test('depth is in cm and must be confirmed on a complete span',()=>{
 const d={w:480,h:640,a:{x:230,y:100},b:{x:230,y:480}}
 assert.equal(sandbox.depthState(d,19),20)
 for(const bad of [0,-1,101,NaN,Infinity])assert.equal(sandbox.depthState(d,bad),0)
 for(const b of [null,{x:230,y:50},{x:230,y:110},{x:230,y:640},{x:-4,y:480}]){
  assert.equal(sandbox.depthState({...d,b},19),0)
 }
})
test('apply only after review, map back to source pixels, discard stale or canceled drafts',()=>{
 const elements={},$=id=>elements[id]??={value:'',hidden:true}
 const w=540,h=720,px=fan(w,h,276,202,338)
 const g=new Proxy({getImageData:()=>({data:px})},{get:(t,k)=>t[k]||(()=>{})})
 const ctx=vm.createContext({$,location:{pathname:'/'},document:{createElement:()=>({getContext:()=>g})},
  v:{currentTime:0,paused:true,videoWidth:1080,videoHeight:1440,pause(){}},
  url:'test',stream:null,busy:false,region:null,quad:null,gray:x=>x})
 const run=src=>vm.runInContext(src,ctx)
 const canvas=$('depthCanvas')
 canvas.getContext=()=>g
 canvas.getBoundingClientRect=()=>({left:10,top:30,width:270,height:360})
 run(code+';function render(){pxPerCm=scaleValue()} initDepth()')
 $('scannerDepth').value='19'
 $('depthFind').onclick()
 assert.ok(run('depthDraft.auto'))
 assert.equal(run('scaleValue()'),0)
 $('depthReset').onclick()
 const tap=(x,y)=>{canvas.onpointerdown({isPrimary:true,clientX:x+10,clientY:y+30,pointerId:1});canvas.onpointerup({pointerId:1})}
 tap(136,100);tap(136,271)
 $('depthApply').onclick()
 assert.equal(run('pxPerCm'),36)
 assert.equal(run('areaText(12960,pxPerCm)'),'10.0 cm²')
 assert.equal(run('depthDraft'),null)
 $('depthFind').onclick();$('scannerDepth').value='15';$('depthCancel').onclick()
 assert.equal(run('scaleValue()'),36)
 $('depthFind').onclick();ctx.v.currentTime=1;$('depthApply').onclick()
 assert.equal(run('scaleValue()'),36)
 ctx.region={x:20,y:20,w:300,h:300};$('depthApply').onclick()
 assert.equal(run('scaleValue()'),0)
})
