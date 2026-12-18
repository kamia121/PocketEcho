import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

function fixture(){
 const el={spanCm:{value:'5'},aspect:{value:'1.33'}}
 const ctx=vm.createContext({$:id=>el[id],v:{videoWidth:640,videoHeight:450},location:{pathname:'/'},region:null,quad:null})
 const run=src=>vm.runInContext(src,ctx)
 run(fs.readFileSync(new URL('../public/chambers.js',import.meta.url),'utf8'))
 run(`chamber='la';study=studies.a4c=emptyStudy();checkScaleGeometry()
  const ruler=(step=20,depth=18)=>({step,depth,radial:true,revision:scaleRevision,a:{x:0,y:0},b:{x:0,y:step*depth}})
  const la=study.la.area={ruler:ruler()},ra=study.ra.area={ruler:ruler()}
  const result=trace=>areaText(10000,areaScale(trace))`)
 return run
}
test('18 cm depth needs confirmation and incompatible saved scales suppress both conversions',()=>{
 const run=fixture()
 assert.match(run('result(la)'),/px²/)
 assert.equal(run('acceptedRuler={depth:18,step:20};result(ra)'),'25.0 cm²')
 for(const bad of ['ruler(25)','ruler(20,16)']){
  run('ra.ruler='+bad)
  for(const k of ['la','ra'])assert.match(run('result('+k+')'),/px²/)
 }
 assert.match(run('ra.ruler=ruler();la.ruler.b.y=240;result(la)'),/px²/)
})
test('changing source geometry retires manual marks and old ruler confirmations',()=>{
 for(const change of ['region={x:20,y:30,w:400,h:300}','quad=[{x:5,y:0}]','v.videoWidth=800','study.box=".8"','study.guided=false']){
  const run=fixture()
  run('acceptedRuler={depth:18,step:20};scaleMarks=[{x:2,y:0},{x:2,y:100}];pxPerCm=scaleValue()')
  assert.equal(run('checkScaleGeometry();result(la)'),'25.0 cm²')
  run(change+';checkScaleGeometry()')
  assert.equal(run('scaleMarks.length'),0)
  assert.equal(run('acceptedRuler'),null)
  assert.match(run('result(ra)'),/px²/)
  assert.match(run('region=null;checkScaleGeometry();result(la)'),/px²/)
 }
})
test('manual scale follows distance squared and invalid edits cannot fall back to a draft ladder',()=>{
 const run=fixture()
 run('la.ruler=ra.ruler={...ruler(20,15),radial:false};scaleMarks=[{x:2,y:0},{x:2,y:100}]')
 assert.equal(run('pxPerCm=scaleValue();result(la)'),'25.0 cm²')
 assert.equal(run('$("spanCm").value=10;pxPerCm=scaleValue();result(la)'),'100.0 cm²')
 assert.match(run('scaling=true;result(la)'),/px²/)
 for(const d of ['0','NaN','Infinity','-1','101'])
  assert.match(run('scaling=false;$("spanCm").value='+d+';pxPerCm=scaleValue();result(ra)'),/px²/)
})
test('two labeled ladders with inconsistent spacing are rejected even at different brightness',()=>{
 const run=fixture()
 run(`const pixels=new Uint8Array(400*640)
 function ladder(x,d,brightness){
  for(let j=0;j<=15;j++){
   const i=(85+j*d)*400+x
   for(let k=0;k<2;k++)pixels.fill(brightness,i+400*k,i+400*k+(j%5?2:7))
   if(j%5===0)for(let k=-5;k<=5;k++)pixels.fill(brightness,i+k*400+20,i+k*400+26)
  }
 }`)
 assert.equal(run('ladder(342,30,230);depthLadder(pixels,400,640).step'),30)
 assert.equal(run('ladder(22,23,120);depthLadder(pixels,400,640)'),null)
})
