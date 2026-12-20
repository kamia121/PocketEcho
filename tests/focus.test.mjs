import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const code=name=>fs.readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8')
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
function setup(w,h,W,H){
 const els={},$=id=>els[id]??={style:{},classList:{toggle(){}}}
 const vp=$('viewport'),style=$('mediaPlane').style
 let capture
 Object.assign(vp,{clientWidth:W,clientHeight:H,getBoundingClientRect:()=>({left:9,top:27}),
  addEventListener:(type,fn)=>{if(type==='pointermove')capture=fn}})
 const v={videoWidth:w,videoHeight:h,addEventListener(){},currentTime:0}
 const c={width:w,height:h,style:{},getBoundingClientRect:()=>({
  left:9+parseFloat(style.left),top:27+parseFloat(style.top),
  width:parseFloat(style.width),height:parseFloat(style.height)})}
 const path=[[.38*w,.4*h],[.58*w,.63*h]]
 const ctx=vm.createContext({$,v,c,bar:{},url:'test',window:{},stream:null,drag:null,
  rec:null,worker:null,busy:false,borderLive:false,plane:"a4c",isAtrium:()=>false,drawing:false,picking:false,scaling:false,
  saxMarks:null,chamber:'lv',track:{count:1,frames:[{path}]},traces:{},active:'',atrialCine:()=>null})
 const run=src=>vm.runInContext(src,ctx)
 // Exercise the actual inverse touch transform with the CSS rectangle.
 run(code('app').match(/function fit\(\)\{[^]*?\n\}/)[0])
 run(code('chambers').match(/function handlePoint\(e\)\{[^]*?\n\}/)[0])
 run(code('viewer')+';function render(){layoutViewer()} initViewer();cinema(true);render()')
 const box=()=>run('viewer.box')
 function check(){
  const b=box()
  near(b.width/w,b.height/h)
  for(const [x,y] of path){
   const p=ctx.handlePoint({clientX:9+b.left+b.scale*x,clientY:27+b.top+b.scale*y})
   near(p.x,x);near(p.y,y)
  }
  assert.deepEqual(path,[[.38*w,.4*h],[.58*w,.63*h]])
 }
 return {ctx,run,box,vp,$,check,capture,rotate:()=>{[vp.clientWidth,vp.clientHeight]=[vp.clientHeight,vp.clientWidth]}}
}
const point=(x,y,id=1)=>({pointerId:id,clientX:x+9,clientY:y+27})
for(const [w,h,W,H] of [[648,1152,720,320],[1152,648,320,720]]){
 test('focus and pinch round trip for '+w+' by '+h+' video',()=>{
  const {vp,run,box,rotate,check,$}=setup(w,h,W,H)
  check()
  const initial=box()
  for(const [x,y] of [[.38*w,.4*h],[.58*w,.63*h]]){
   assert.ok(initial.left+x*initial.scale>=0&&initial.left+x*initial.scale<=W)
   assert.ok(initial.top+y*initial.scale>=0&&initial.top+y*initial.scale<=H)
  }
  vp.onpointerdown(point(W/2-50,H/2))
  vp.onpointerdown(point(W/2+50,H/2,2))
  vp.onpointermove(point(W/2+85,H/2,2))
  const zoomed=box()
  assert.ok(zoomed.zoom>initial.zoom)
  rotate()
  vp.onpointermove(point(28,55,2))
  near(box().zoom,zoomed.zoom)
  assert.equal(run('touches.size'),0)
  check()
  rotate();run('render()');check()
  near(box().left,zoomed.left);near(box().top,zoomed.top)
  $('focusView').onclick()
  near(box().zoom,1);check()
 })
}
test('pan overshoot is clamped before rotation, including an intermediate zero height',()=>{
 const {vp,run,box,check}=setup(640,480,600,400)
 run('setMagnification(3,320,240);render()')
 vp.onpointerdown(point(230,160))
 vp.onpointermove(point(-2000,3000))
 const b=box()
 near(b.left+b.width,b.W);near(b.top,0)
 near(run('viewer.custom.x'),(b.W/2-b.left)/b.scale)
 near(run('viewer.custom.y'),(b.H/2-b.top)/b.scale)
 vp.clientHeight=0;run('render()')
 assert.equal(box(),null)
 vp.clientWidth=320;vp.clientHeight=740;run('render()')
 near(box().zoom,3);check()
 assert.equal(run('viewer.pan'),null)
})
test('live tracking never changes full frame or a chosen zoom',()=>{
 const {run,box,check}=setup(640,480,320,740)
 run('stream={};borderLive=true;liveRegion([[200,150],[370,320]]);render()')
 near(box().zoom,1)
 run('liveRegion(null);render();zoomBy(1.3)')
 const chosen=box()
 for(const path of ['[[205,150],[360,320]]','null','[[10,80],[205,290]]','[]']){
  run('liveRegion('+path+');render()')
  near(box().zoom,1.3);near(box().left,chosen.left);near(box().top,chosen.top);check()
 }
})
test('orientation change cancels a captured point edit before a stale move',()=>{
 const {ctx,rotate,capture,$,run,check}=setup(640,480,320,740)
 ctx.drag={point:{x:100,y:220},id:1}
 rotate();capture()
 assert.equal(ctx.drag,null)
 assert.equal($('loupe').hidden,true)
 run('render()');check()
})
