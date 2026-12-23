const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const el={},html=fs.readFileSync('dist/index.html','utf8')
for(const [,id] of html.matchAll(/ id=(\w+)/g))el[id]={removeAttribute(){},classList:{toggle(){}},clientWidth:624,clientHeight:480,getBoundingClientRect:()=>({left:0,top:0})}
el.c.getContext=()=>new Proxy({},{get:()=>()=>{}})
Object.assign(el.v,{videoWidth:624,videoHeight:480,currentTime:0,duration:3.92,paused:true,pause(){},load(){},removeAttribute(){},addEventListener(){}})
el.beats.replaceChildren=()=>{};const sandbox=vm.createContext({navigator:{standalone:true},matchMedia:()=>({matches:true}),cancelAnimationFrame(){},clearInterval(){},setInterval(){},document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){},getImageData:()=>({data:new Uint8Array(50176)})})}),getElementById:id=>el[id]},window:{},location:{pathname:'/',href:'https://example.org/',protocol:'https:'},URL})
Object.assign(sandbox,{performance,Blob,setTimeout,clearTimeout,Option:class{}})
el.beats.replaceChildren=()=>el.beats.options=[]
el.beats.appendChild=o=>el.beats.options.push(o)
for(const k of ['ED','ES'])el[k].getContext=el.c.getContext
const pair=(ef,flag)=>({ed:2,es:20,ef,flag,drawable:true,pointsED:Array(84).fill(20),pointsES:Array(84).fill(25),issues:flag?['Review ED']:[]})
sandbox.output={ef:60,grade:'red',reason:'Review ED',passed:2,screened:59,kept:59,first:1,beats:[pair(83,true),pair(58,false),pair(60,false)]}
vm.runInContext(fs.readFileSync('dist/edges.js','utf8'),sandbox)
vm.runInContext(fs.readFileSync('dist/depth.js','utf8'),sandbox)
vm.runInContext(fs.readFileSync('dist/motion.js','utf8'),sandbox)
vm.runInContext(fs.readFileSync('dist/chambers.js','utf8'),sandbox)
vm.runInContext(fs.readFileSync('dist/viewer.js','utf8'),sandbox)
vm.runInContext(fs.readFileSync('dist/app.js','utf8'),sandbox)
vm.runInContext("load(new Blob([]));moveTo=async t=>{v.currentTime=t};job=async()=>output",sandbox)
el.v.duration=1;el.bar.max=1
;(async()=>{
 await el.analyze.onclick()
 assert.equal(el.stateBar.value,100,el.state.textContent)
 assert.equal(el.beats.value,'1')
 assert.match(el.selection.textContent,/59.0%/)
 assert.equal(el.includePair.disabled,false)
 el.includePair.onclick()
 assert.match(el.selection.textContent,/60.0%/)
 el.beats.value='0'
 await el.beats.onchange()
 assert.match(el.pairNote.textContent,/Review ED/)
 el.includePair.onclick()
 assert.match(el.selection.textContent,/71.5%/)
 assert.equal(el.median.textContent,'Normal · EF 59.0%')
 el.c.width=624;el.c.height=480;el.loupe.getContext=el.c.getContext;el.loupe.style={}
 const tap=(x,y)=>{el.c.onpointerdown({isPrimary:true,clientX:x,clientY:y,pointerId:1});el.c.onpointerup()}
 function rectangle(width){
  for(const [x,y] of [[0,0],[0,50],[0,100],[width/2,100],[width,100],[width,50],[width,0]])tap(x+100,y+100)
 }
 // Feed a deterministic display track, including a withheld and partial sample.
 const vmCall=script=>vm.runInContext(script,sandbox)
 assert.match(el.wallStatus.textContent,/No usable/)
 sandbox.output.T=50
 sandbox.output.wall={valid:new Uint8Array(50).fill(20),points:new Float32Array(50*84)}
 const initial=[56,91]
 for(let k=1;k<=40;k++)initial.push(k<=20?40:72,91-Math.min(k,41-k)*3)
 for(let j=0;j<50;j++)sandbox.output.wall.points.set([...initial,56,31],j*84)
 sandbox.output.wall.points[5*84+34]=49
 sandbox.output.wall.valid[4]=0
 sandbox.output.wall.valid[5]=19
 await el.analyze.onclick()
 assert.equal(el.wallReview.hidden,false)
 assert.match(el.wallStatus.textContent,/LV border/)
 assert.equal(vmCall('track.frames[2].path.length'),37)
 assert.equal(vmCall('track.frames[5].path.length'),35)
 assert.equal(el.v.playbackRate,.5)
 el.wallSpeed.onclick()
 assert.equal(el.v.playbackRate,.25)
 el.wallSpeed.onclick()
 assert.equal(el.v.playbackRate,1)
 el.wallSpeed.onclick()
 assert.equal(el.v.playbackRate,.5)
 el.bar.value=.08;el.bar.oninput()
 assert.match(el.wallStatus.textContent,/withheld/)
 el.next.onclick()
 assert.match(el.wallStatus.textContent,/Partial/)
 let callback
 el.v.requestVideoFrameCallback=f=>{callback=f;return 1}
 el.v.cancelVideoFrameCallback=()=>{callback=null}
 el.v.paused=false;vmCall('follow()')
 callback(0,{mediaTime:.08})
 assert.match(el.wallStatus.textContent,/withheld/)
 el.v.currentTime=1;callback(0,{mediaTime:1})
 assert.equal(el.v.currentTime,0)
 el.wallLoop.onclick()
 el.v.currentTime=1;callback(0,{mediaTime:1})
 assert.equal(el.v.currentTime,1)
 assert.match(el.wallStatus.textContent,/Outside/)
 el.walls.onclick()
 assert.equal(callback,null)
 assert.equal(el.v.playbackRate,1)
 el.v.paused=true;el.v.currentTime=.1;el.walls.onclick()
 // Use a centered A4C contour to check names, laterality and selection.
 for(let j=0;j<50;j++){
  const arc=[56,91]
  for(let k=1;k<=40;k++)arc.push(k<=20?40+j*.1:72-j*.1,91-Math.min(k,41-k)*3)
  sandbox.output.wall.points.set([...arc,56,31],j*84)
 }
 sandbox.output.wall.valid.fill(20)
 el.motionPanel.open=true
 el.curve0.getContext=el.c.getContext
 sandbox.output.beats.push({...pair(61,false),ed:23,es:40})
 await el.analyze.onclick()
 assert.equal(el.compareMotion.hidden,false)
 assert.equal(el.compareMotion.textContent,'Compare 2 beats')
 el.compareMotion.onclick()
 assert.equal(el.spread0.hidden,false)
 assert.match(el.spread0.textContent,/2\/2/)
 assert.equal(vmCall('track.peers.length'),1)
 el.includePair.onclick()
 assert.equal(el.compareMotion.hidden,true)
 assert.equal(el.spread0.hidden,true)
 el.includePair.onclick()
 assert.equal(el.spread0.hidden,false)
 el.compareMotion.onclick()
 assert.equal(el.spread0.hidden,true)
 sandbox.output.beats.pop()
 assert.equal(el.segName0.textContent,'14 Apical septal')
 assert.equal(el.segName5.textContent,'6 Basal anterolateral')
 // Mimic a phone fitting a native clip inside a smaller player. The
 // screen mapping must round-trip into the same source pixel at any zoom.
 {
  const vp=el.viewport,plane=el.mediaPlane
  const original=el.c.getBoundingClientRect
  vp.clientWidth=346;vp.clientHeight=310
  el.c.style={};plane.style={}
  el.c.getBoundingClientRect=()=>({
   left:parseFloat(plane.style.left)+7,top:parseFloat(plane.style.top)+15,
   width:parseFloat(plane.style.width),height:parseFloat(plane.style.height)
  })
  const verify=()=>{
   const b=vmCall('viewer.box')
   assert.ok(Math.abs(b.width/b.height-624/480)<1e-8)
   const p=sandbox.handlePoint({clientX:7+b.left+321*b.scale,clientY:15+b.top+231*b.scale})
   assert.ok(Math.abs(p.x-321)<1e-6&&Math.abs(p.y-231)<1e-6)
   return b
  }
  const before=vmCall('JSON.stringify(track.frames[2].path)')
  sandbox.render()
  assert.ok(verify().zoom>1)
  el.focusView.onclick()
  assert.equal(verify().zoom,1)
  el.focusView.onclick();el.expandView.onclick()
  assert.equal(vmCall('viewer.wide'),true)
  const firstZoom=verify().zoom
  vp.onpointerdown({pointerId:1,clientX:110,clientY:155})
  vp.onpointerdown({pointerId:2,clientX:210,clientY:155})
  vp.onpointermove({pointerId:2,clientX:250,clientY:155})
  assert.ok(verify().zoom>firstZoom)
  vp.onpointerup({pointerId:2})
  vp.onpointermove({pointerId:1,clientX:100,clientY:155})
  vp.onpointerup({pointerId:1})
  vp.clientWidth=618;vp.clientHeight=292;sandbox.render();verify()
  el.railBorder.onclick();assert.equal(el.c.style.visibility,'hidden')
  el.expandView.onclick();assert.equal(el.c.style.visibility,'')
  assert.equal(vmCall('JSON.stringify(track.frames[2].path)'),before)
  assert.equal(vmCall('viewer.wide'),false)
  vmCall('scaling=true');sandbox.render();assert.equal(verify().zoom,1)
  vmCall('scaling=false')
  el.c.getBoundingClientRect=original;delete plane.style
 }
 console.log('Shared image geometry, zoom, pan, rotation and native touch coordinates passed')
 el.toggleHinges.onclick()
 assert.equal(vmCall('track.hinges'),true)
 el.bullseye.getContext=el.c.getContext
 el.segmentMap.open=true;el.segmentMap.ontoggle()
 assert.equal(el.mapCount.textContent,'6 / 16')
 assert.match(el.mapResult.textContent,/A4C/)
 const snapshot=vmCall('mapEntry(track)')
 assert.ok(snapshot.values[6]&&!snapshot.values[17])
 el.mapChoice.value='17';el.mapChoice.onchange()
 assert.match(el.mapResult.textContent,/excluded/)
 el.toggleHinges.onclick()
 el.rvSide.onclick()
 assert.equal(el.segName0.textContent,'16 Apical lateral')
 el.segment1.onclick()
 assert.equal(vmCall('track.selected'),1)
 el.toES.onclick()
 assert.equal(el.v.currentTime,.4)
 el.beats.value='0';await el.beats.onchange()
 assert.equal(el.motionGrid.hidden,true)
 assert.equal(el.compareMotion.hidden,true)
 el.la.onclick()
 assert.equal(el.wallReview.hidden,true)
 assert.equal(vmCall('track.on'),false)
 console.log('Border playback, gaps, speed, loop and chamber controls passed')
 el.area.onclick();rectangle(100)
 assert.match(el.result.textContent,/10,?000 px²/)
 el.scaleStart.onclick();tap(10,10);tap(10,110);el.scaleStart.onclick()
 assert.equal(el.result.textContent,'LA area 25.0 cm²')
 el.ra.onclick();el.area.onclick();rectangle(80)
 assert.equal(el.result.textContent,'RA area 20.0 cm²')
 el.c.onpointerdown({isPrimary:true,clientX:180,clientY:150,pointerId:2})
 el.c.onpointermove({clientX:200,clientY:150,pointerId:2});el.c.onpointerup()
 assert.equal(el.result.textContent,'RA area 22.5 cm²')
 el.undo.onclick()
 assert.equal(el.result.textContent,'RA area 20.0 cm²')
 el.rv.onclick();el.ed.onclick();rectangle(100);el.bar.value=.5;el.bar.oninput();el.es.onclick();rectangle(60)
 assert.equal(el.result.textContent,'RV FAC 40.0%')
 el.lv.onclick()
 assert.equal(el.median.textContent,'Normal · EF 59.0%')
 el.la.onclick();assert.equal(el.result.textContent,'LA area 25.0 cm²')
 el.rv.onclick();el.rvClear.onclick()
 el.view.selectedIndex=2;el.view.onchange()
 assert.equal(el.rvAI.hidden,true)
 el.view.selectedIndex=1;el.view.onchange()
 el.lv.onclick();el.bar.value=0;el.bar.oninput();el.ed.onclick();rectangle(100)
 el.bar.value=.5;el.bar.oninput();el.es.onclick();rectangle(60)
 assert.match(el.result.textContent,/Manual EF/)
 assert.match(el.lvValue.textContent,/^EF [0-9.]+%$/)
 el.rv.onclick()
 el.view.selectedIndex=1
 const fake={size:150,x:20,y:40,points:[[14,20],[14,35],[14,50],[28,50],[42,50],[42,35],[42,20]].map(([x,y])=>({x,y}))}
 sandbox.segments=[fake]
 vm.runInContext('rvReady=true;rvBytes=async()=>new Uint8Array(1);job=async()=>({masks:segments})',sandbox)
 el.ed.onclick()
 await el.rvSuggest.onclick()
 assert.match(el.rvStatus.textContent,/Draft ED/)
 el.undo.onclick()
 assert.equal(vm.runInContext('traces.ed.points.length',sandbox),0)
 el.rvClear.onclick()
 sandbox.document.createElement=()=>({getContext:()=>({fillRect(){},drawImage(){},getImageData(){return {data:new Uint8Array(50176).fill(el.v.currentTime*220)}}})})
 sandbox.segments=[110,150,180,150,110,90,100,140,180,115,90,120].map(size=>({...fake,size,points:fake.points.map(p=>({...p,x:p.x*size/180}))}))
 await el.rvRun.onclick()
 assert.match(el.result.textContent,/Draft RV FAC 50.0%/,el.rvStatus.textContent)
 el.lv.onclick()
 el.beats.value='1';await el.beats.onchange()
 assert.match(el.pairNote.textContent,/Check both/)
 function switchView(value){el.plane.value=value;el.plane.onchange()}
 switchView('psax')
 assert.equal(el.lvValue.textContent,'FAC')
 assert.ok(el.aiTools.hidden&&el.la.hidden)
 for(const [key,width] of [['lv',60],['rv',70]]){
  el[key].onclick();el.bar.value=0;el.bar.oninput();el.ed.onclick();rectangle(100)
  el.bar.value=.5;el.bar.oninput();el.es.onclick();rectangle(width)
  assert.equal(el.result.textContent,'PSAX '+key.toUpperCase()+' FAC '+(100-width)+'.0%')
 }
 // Isolate the SAX controller from the video decoder using a moving circle.
 el.lv.onclick()
 const ring=r=>Array.from({length:24},(_,i)=>({x:300+r*Math.cos(i*Math.PI/12),y:240+r*Math.sin(i*Math.PI/12)}))
 sandbox.rings={ed:{time:0,points:ring(80)},es:{time:.3,points:ring(60)}}
 vmCall('study.lv=traces=rings')
 const oldCanvas=sandbox.document.createElement
 sandbox.document.createElement=()=>({getContext:()=>({drawImage(){},getImageData(){
  const data=new Uint8Array(624*480*4)
  for(let y=100;y<380;y++)for(let x=160;x<440;x++){
   const i=(624*y+x)*4
   data[i]=data[i+1]=data[i+2]=Math.hypot(x-300,y-240)>80-20*el.v.currentTime/.3?180:Math.round(el.v.currentTime*30)
  }
  return {data}
 }})})
 el.saxLevel.value='mid';el.saxLevel.onchange()
 el.saxStart.onclick()
 await vmCall('markSax({x:300,y:160})')
 await vmCall('markSax({x:220,y:240})')
 assert.equal(vmCall('track?.supported'),6,el.saxHelp.textContent)
 assert.equal(el.segName0.textContent,'8 Anteroseptal')
 assert.equal(el.reading0.textContent,'+12.5%')
 sandbox.snapshot=snapshot
 vmCall('keptViews={A4C:snapshot};renderMap()')
 assert.equal(el.mapCount.textContent,'10 / 16')
 el.mapChoice.value='12';el.mapChoice.onchange()
 assert.match(el.mapResult.textContent,/A4C.*Mid SAX/)
 el.mapClear.onclick()
 assert.equal(el.mapCount.textContent,'6 / 16')
 assert.equal(el.cyclePair.hidden,true)
 el.es.onclick();el.reset.onclick()
 assert.equal(vmCall('track'),null)
 assert.equal(el.wallReview.hidden,true)
 sandbox.document.createElement=oldCanvas
 console.log('SAX landmarks, segment labels and trace invalidation passed')
 switchView('sc4')
 el.bar.value=0;el.bar.oninput();el.ed.onclick();rectangle(100)
 el.bar.value=.5;el.bar.oninput();el.es.onclick();rectangle(60)
 assert.match(el.result.textContent,/SC4 EF/)
 assert.ok(el.aiTools.hidden)
 switchView('plax')
 assert.ok(el.chambers.hidden&&el.traceTools.hidden)
 el.v.duration=3
 vm.runInContext("job=async(data,cb,model,k)=>({ef:k==='plax'&&data.length===64*12544*3?55:10})",sandbox)
 await el.autoRun.onclick()
 assert.match(el.plaxValue.textContent,/55.0%/,el.autoStatus.textContent)
 switchView('psax')
 assert.equal(el.rvValue.textContent,'30.0%')
 switchView('a4c')
 el.la.onclick()
 assert.equal(el.result.textContent,'LA area 25.0 cm²')
 el.reset.onclick();el.ra.onclick();el.reset.onclick()
 // Use textured synthetic source pixels. A flat panel no longer supports an atrial draft.
 sandbox.document.createElement=()=>({getContext:()=>({fillRect(){},drawImage(){},getImageData(){return {data:Uint8Array.from({length:50176},(_,i)=>(Math.floor(i/4)*31+Math.floor(el.v.currentTime*200))%200)}}})})
 sandbox.segments=[100,120,130,120,100].map((size,i)=>({la:{...fake,size,hinges:true,original:fake.points.map(p=>({...p,x:p.x+1}))},ra:{...fake,size:140-Math.abs(i-3)*10}}))
 vm.runInContext('atrialBytes=async()=>new Uint8Array(1);job=async()=>({masks:segments})',sandbox)
 await el.autoRun.onclick()
 assert.match(el.raValue.textContent,/cm²/,el.autoStatus.textContent)
 assert.equal(el.area.textContent,'RA 1.32 s')
 el.la.onclick();assert.equal(el.area.textContent,'LA 1.28 s')
 assert.equal(el.atrialReview.hidden,false)
 const firstX=vmCall('traces.area.points[0].x')
 el.atrialSource.onclick()
 assert.equal(vmCall('traces.area.raw'),true)
 assert.notEqual(vmCall('traces.area.points[0].x'),firstX)
 el.atrialSource.onclick()
 assert.equal(vmCall('traces.area.points[0].x'),firstX)
 assert.equal(vmCall('traces.area.hinges'),true)
 el.atrialToggle.onclick()
 assert.match(el.atrialInfo.textContent,/Track hidden/)
 el.atrialToggle.onclick()
 el.atrialCurve.getContext=el.c.getContext
 el.atrialCurve.width=620;el.atrialCurve.height=70
 vm.runInContext('traces.scan.peaks=[2,3]',sandbox)
 el.bar.max=3
 el.atrialPeak.onclick()
 assert.equal(el.v.currentTime,1.325)
 assert.equal(el.area.textContent,'LA 1.28 s')
 el.v.paused=false;el.v.currentTime=0
 sandbox.checkLoop()
 assert.equal(el.v.currentTime,1.2)
 el.v.paused=true
 el.bar.max=3;el.bar.value=1.24;el.bar.oninput()
 assert.equal(el.atrialUse.disabled,false)
 el.atrialUse.onclick()
 assert.equal(el.area.textContent,'LA 1.24 s')
 vm.runInContext('recordEdit(traces.area);traces.area.points[0].x+=2',sandbox)
 assert.notEqual(vmCall('traces.area.points[0].x'),vmCall('traces.scan.samples[1].points[0].x'))
 el.bar.value=1.29;el.bar.oninput()
 assert.equal(el.atrialUse.disabled,true)
 el.atrialUse.onclick()
 assert.equal(el.area.textContent,'LA 1.24 s')
 el.area.onclick();el.undo.onclick()
 el.reset.onclick();assert.equal(el.atrialReview.hidden,true)
 el.bar.value=.6;el.bar.oninput()
 sandbox.segments=sandbox.segments.slice(0,1)
 await el.autoHere.onclick()
 assert.equal(el.area.textContent,'LA 0.60 s')
 assert.equal(vm.runInContext('study.ra.area.time',sandbox),1.325)
 // An existing single-frame outline should not block tracking or be replaced by it.
 const originalLA=vmCall('study.la.area')
 sandbox.segments=Array(5).fill(sandbox.segments[0])
 await el.autoRun.onclick()
 assert.equal(vmCall('study.la.area'),originalLA)
 assert.equal(el.autoRun.textContent,'Play LA track',el.autoStatus.textContent)
 assert.equal(vmCall('study.la.area.saved'),true)
 sandbox.testRuler=radialExample(18)
 vmCall('study.la.area.ruler=study.ra.area.ruler=testRuler;render()')
 assert.equal(el.confirmDepth.hidden,true) // manual scale has priority
 el.scaleClear.onclick()
 assert.match(el.laValue.textContent,/px²/)
 assert.equal(el.confirmDepth.textContent,'Confirm 18 cm depth')
 el.confirmDepth.onclick()
 assert.match(el.raValue.textContent,/cm²/)
 assert.match(el.laValue.textContent,/cm²/)
 assert.equal(vmCall('areaScale({ruler:{...testRuler,step:27}})'),0)
 assert.equal(vmCall('areaScale({ruler:{...testRuler,depth:16}})'),0)
 el.confirmDepth.onclick()
 assert.match(el.laValue.textContent,/px²/)
 el.confirmDepth.onclick()
 const supported={la:{...fake,edge:.6},ra:{...fake,edge:.7}}
 const good=Array(5).fill(supported),bad=Array(5).fill({la:null,ra:null})
 assert.ok(sandbox.preferCentered(bad,good,false,'ra'))
 assert.ok(!sandbox.preferCentered(good,good,false,'ra'))
 assert.ok(!sandbox.preferCentered(good,bad,false,'la'))
 assert.ok(!sandbox.preferCentered(bad,good.slice(0,2),false,'ra'))
 assert.ok(sandbox.preferCentered([{la:fake}],[supported],true,'ra'))
 assert.ok(!sandbox.preferCentered([{la:fake}],[supported],true,'la'))
 const circle=(x,y)=>Math.hypot(x-100,y-100)>50?180:10
 const landmarks=[{x:50,y:100},{x:100,y:50},{x:150,y:100},{x:100,y:150}]
 const fit=sandbox.fitContour(landmarks,true,false,circle)
 assert.ok(fit&&Math.abs(sandbox.measure(fit,false)/(Math.PI*2500)-1)<.1)
 assert.equal(sandbox.fitContour(landmarks,true,false,()=>0),null)
 const long=sandbox.fitContour([{x:50,y:150},{x:100,y:50},{x:150,y:150}],false,true,(x,y)=>Math.hypot(x-100,(y-150)/2)>50?160:5)
 assert.ok(long&&Math.abs(sandbox.measure(long,true)/(Math.PI*2500*100*2/3)-1)<.1)
 console.log('View isolation, bilateral PSAX, guided contours, SC4, PLAX and atria passed')
 el.clearAll.onclick()
 assert.equal(vmCall('acceptedRuler'),null)
 assert.equal(vmCall('study.ra.scan'),undefined)
 assert.equal(el.atrialReview.hidden,true)
 assert.equal(vmCall('track'),null)
 assert.equal(el.laValue.textContent,'Area')
 assert.equal(el.raValue.textContent,'Area')
 assert.equal(el.rvValue.textContent,'FAC')
 assert.equal(vm.runInContext('pxPerCm',sandbox),0)

 assert.equal(el.selection.textContent,'')
 assert.equal(el.includePair.onclick,null)
 assert.equal(vmCall('Object.keys(keptViews).length'),0)
 assert.equal(el.segmentMap.hidden,true)
 const stack=sandbox.previewStack([0,1,2,3,4,5,6].map(i=>({t:i*80,a:new Uint8Array(12544).fill(i)})))
 assert.deepEqual(Array.from({length:13},(_,k)=>stack[12544*k]),[0,1,2,3,4,5,6,6,6,6,6,6,6])
 assert.equal(sandbox.previewContour(initial.concat([56,31]),20,new Uint8Array(12544),{x:0,y:0,w:112,h:112},112,112),null)
 vmCall("keptViews={A4C:snapshot}")
 el.mapFile.onchange({target:{files:[new Blob([])]}})
 assert.equal(el.mapCount.textContent,'6 / 16')
 el.clearAll.onclick()
 assert.equal(el.segmentMap.hidden,true)
 assert.equal(vmCall('Object.keys(keptViews).length'),0)
 console.log('Pair review, hinge toggles, live input, study map and discard passed')
})().catch(e=>{console.error(e);process.exitCode=1})

// Generated tick patterns only. No camera clips in the test suite.
function ladder(spacing,labels=true,skip=[]){
 const w=400,h=640,pixels=new Uint8Array(w*h)
 for(let j=0;j<=15;j++){
  if(skip.includes(j))continue
  const y=85+spacing*j,x=342+Math.floor(j/4)
  for(let k=0;k<2;k++)pixels.fill(230,(y+k)*w+x,(y+k)*w+x+(j%5?2:7))
  if(j%5===0&&labels)for(let k=-5;k<=5;k++)pixels.fill(220,(y+k)*w+x+20,(y+k)*w+x+26)
 }
 return sandbox.depthLadder(pixels,w,h)
}
for(const n of [23,30,34])assert.ok(Math.abs(ladder(n).step-n)<.02)
assert.equal(ladder(30,false),null)
assert.equal(ladder(30,true,[1,5,8,14]),null)
assert.equal(sandbox.depthLadder(new Uint8Array(400*640),400,640),null)
console.log('Depth ticks, absent labels and missing ruler checks passed')
const contour=(size,edge)=>({size,x:40,y:65,edge,points:[{x:25,y:55},{x:55,y:75}]})
const peaks=[.75,.95,1,.8].map((size,i)=>({la:contour(400*size,i===2?.05:.95),ra:contour(300*size,.9)}))
assert.equal(sandbox.jointPeak(peaks),1)
assert.equal(sandbox.jointPeak(peaks.map(m=>({...m,ra:null}))),-1)
console.log('Shared phase favors two supported borders')

{
 const samples=Array.from({length:28},(_,i)=>{
  const size=800+200*Math.cos((i-4)*Math.PI/6)
  return {...contour(size,.8),hinges:true}
 })
 assert.deepEqual([...sandbox.atrialPeaks(samples,24)].sort((a,b)=>a-b),[4,16])
 const both={samples:samples.map(s=>({...s,matches:8})),peaks:[4]}
 assert.equal(sandbox.pairedAtrialFrame(both,both),4)
 assert.equal(sandbox.pairedAtrialFrame(both,{...both,samples:both.samples.map(m=>({...m,hinges:false}))}),-1)
 samples[4]=null;samples[16].repeat=true
 const gaps=sandbox.atrialPeaks(samples,24)
 assert.ok(gaps.every(i=>i!==16&&Math.abs(i-4)>1))
 assert.deepEqual([...sandbox.atrialPeaks(Array(16).fill(contour(900,.8)),24)],[])
 const src=Array.from({length:12},(_,i)=>({la:{...contour(900,.9),points:[
  [50,50],[60,60],[60,70],[50,i===5?100:80],[40,70],[40,60]
 ].map(([x,y])=>({x,y}))}}))
 const frames=src.map((_,i)=>({time:i/24,crop:{x:0,y:0,side:112}}))
 vm.runInContext('c.width=624;c.height=480',sandbox)
 const scan=sandbox.atrialScan(src,frames,'la',true,24)
 assert.equal(scan.samples[5],null)
 assert.equal(scan.samples[4].points[0].x,62)
 console.log('Independent atrial peaks, flat series, outlying length and mirrored geometry passed')
}

// Generated sector geometry. The final printed dot can be one interval
// short of the full depth. Do not interpret isolated diagonal graphics.
function radialExample(depth,side=-1,arc=true,omit=[]){
 const w=640,h=450,px=new Uint8Array(w*h),step=20,x0=320,y0=30
 if(arc)for(let y=y0;y<h;y++)for(let x=x0-220;x<=x0+220;x++){
  if(Math.abs(x-x0)<.55*(y-y0)&&Math.hypot(x-x0,y-y0)<=depth*step)px[y*w+x]=54
 }
 for(let j=0;j<depth;j++){
  if(omit.includes(j))continue
  const x=Math.round(x0+side*j*step/Math.SQRT2),y=Math.round(y0+j*step/Math.SQRT2)
  for(let a=y-1;a<=y+1;a++)px.fill(222,a*w+x-1,a*w+x+2)
 }
 return sandbox.radialRuler(px,w,h)
}
for(const n of [12,15,18,20])for(const side of [1,-1]){
 const r=radialExample(n,side)
 assert.equal(r?.depth,n)
 assert.ok(Math.abs(r.step-20)<.1)
}
assert.equal(radialExample(18,-1,false),null)
assert.equal(radialExample(18,-1,true,[10])?.depth,18)
assert.equal(radialExample(18,-1,true,[3,5,7,11,13,15]),null)
console.log('Diagonal dot spacing, arc support, missing marks and depth checks passed')
