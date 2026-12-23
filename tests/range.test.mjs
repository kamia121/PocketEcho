import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read=file=>fs.readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
function fixture(duration=12){
 const nodes={},events={},seeks=[],samples=[]
 const noop=()=>{}
 for(const [,id] of read('index.html').matchAll(/ id=(\w+)/g)){
  nodes[id]={id,classList:{toggle:noop},removeAttribute:noop,setAttribute(k,v){this[k]=v},
   getBoundingClientRect:()=>({left:50,top:0,width:240}),replaceChildren:noop}
 }
 const ctx=new Proxy({getImageData:()=>({data:new Uint8Array(50176).fill(Math.round(v.currentTime*120)%210)})},{get:(t,k)=>t[k]||noop})
 const canvas=()=>({getContext:()=>ctx})
 const {v,c}=nodes
 Object.assign(c,canvas(),{width:624,height:480})
 Object.assign(v,{duration,currentTime:0,videoWidth:624,videoHeight:480,paused:true,
  pause(){this.paused=true},async play(){this.paused=false;events.play.forEach(fn=>fn())},
  addEventListener(k,fn){(events[k]??=[]).push(fn)},load:noop,
  requestVideoFrameCallback(fn){this.tick=fn;return 1},cancelVideoFrameCallback(){this.tick=null}})
 const env=vm.createContext({navigator:{standalone:true},matchMedia:()=>({matches:true}),window:{},
  location:{protocol:'https:',pathname:'/',href:'https://example.org/'},performance,URL,Blob,
  setTimeout,clearTimeout,clearInterval,setInterval,cancelAnimationFrame:noop,Option:class{},
  document:{createElement:canvas,getElementById:id=>nodes[id]},seeks,samples})
 const run=code=>vm.runInContext(code,env)
 for(const file of ['motion','chambers','viewer','app'])run(read(file+'.js'))
 run(`load(new Blob([]));bar.max=v.duration;render()
  moveTo=async t=>{seeks.push(t);v.currentTime=t}
  rvBytes=atrialBytes=async()=>new Uint8Array(1)
  readSector=()=>({box:{x:0,y:0,side:480}});frameLV=async()=>null
  job=async data=>{samples.push(data.length);throw Error('stop after sampling')}`)
 function drag(id,x,dx){
  const e={target:nodes[id],pointerId:9,isPrimary:true,button:0,clientX:x+50}
  nodes.rangeRail.onpointerdown(e)
  e.clientX+=dx;nodes.rangeRail.onpointermove(e);nodes.rangeRail.onpointerup(e)
 }
 return {nodes,run,v,drag,seeks,samples}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)

test('move the range, trim both ends, fine tune with keys, reset and load a fresh clip',()=>{
 const {nodes:n,run,v,drag}=fixture()
 assert.equal(n.inTime.textContent,'8.00 s')
 run("applyRange({start:10,length:2},'move')")
 drag('rangeBand',220,-98)
 close(run('scanRange().start'),5)
 close(run('scanRange().length'),2)
 drag('rangeStart',100,-20)
 drag('rangeEnd',155,10)
 close(run('scanRange().start'),4);close(run('scanRange().end'),7.5)
 assert.equal(n.rangeLength.textContent,'3.50 s')
 n.rangeStart.onkeydown({key:'ArrowRight',preventDefault(){}})
 close(v.currentTime,4.02)
 drag('rangeBand',100,-1000);close(v.currentTime,0)
 drag('rangeBand',80,1000);close(run('scanRange().end'),12)
 n.rangeReset.onclick();close(v.currentTime,8);assert.ok(n.rangeReset.disabled)
 drag('rangeTrack',120,0)
 close(run('scanRange().start'),4)
 run('load(new Blob([]))')
 assert.equal(run('clipRanges.size'),0)
 assert.equal(n.inTime.textContent,'8.00 s')
})
test('loop without contours, loop to the very end, and override a shorter LV pair',()=>{
 const {nodes:n,run,v,drag}=fixture()
 run("applyRange({start:10,length:2},'move')")
 drag('rangeBand',220,-98)
 n.rangeLoop.onclick()
 assert.equal(v.paused,false);assert.equal(v.loop,false)
 assert.equal(n.rangeLoop['aria-pressed'],'true')
 v.currentTime=7;v.tick(0,{mediaTime:7});close(v.currentTime,5)
 run("track={on:true,count:1,loop:true,motion:{ed:5,es:12},start:5,step:.02};$('motionPanel').open=true")
 v.currentTime=6.75;run('checkLoop()');close(v.currentTime,6.75)
 v.currentTime=7;run('checkLoop()');close(v.currentTime,5)
 run('track=null')
 n.rangeLoop.onclick()
 assert.equal(v.loop,true)
 v.currentTime=9;run('checkLoop()');close(v.currentTime,9)
 n.rangeReset.onclick();n.rangeLoop.onclick()
 v.currentTime=12;v.paused=true;v.onended()
 close(v.currentTime,8);assert.equal(v.paused,false)
})
test('analysis samples use absolute times inside the marked interval for each model',async()=>{
 for(const [kind,button,fps] of [['lv','analyze',50],['rv','rvRun',12],['atria','autoRun',24],['plax','autoRun',15]]){
  const {nodes:n,v,seeks,samples,run}=fixture(20)
  if(kind==='plax'){n.plane.value='plax';n.plane.onchange()}
  else if(kind!=='lv')n[kind==='atria'?'la':'rv'].onclick()
  v.currentTime=7.25;n.markIn.onclick();v.currentTime=9.25;n.markOut.onclick()
  close(run('scanRange().start'),7.25);close(run('scanRange().end'),9.25)
  n.rangeLoop.onclick()
  await n[button].onclick()
  assert.equal(samples.length,1,kind+': '+[n.state.textContent,n.rvStatus.textContent,n.autoStatus.textContent])
  const times=seeks.slice(-fps*2)
  assert.equal(times.length,fps*2)
  for(let i=0;i<times.length;i++)close(times[i],7.25+i/fps)
  assert.ok(seeks.every(t=>t>=7.25&&t<9.25))
  assert.equal(samples[0],12544*(kind==='plax'?64*3:kind==='atria'?fps*4:fps*2))
 }
})
test('preserve default analysis windows and clamp long selections to model budgets',()=>{
 const {run,nodes:n,drag}=fixture(90)
 for(const [kind,from,max] of [['lv',86,4],['atria',88.2,3],['rv',88,2],['plax',0,64/15]]){
  close(run("scanRange('"+kind+"').start"),from)
  close(run("scanRange('"+kind+"').max"),max)
 }
 n.longScan.checked=true;n.longScan.onchange()
 close(run('scanRange().start'),0);close(run('scanRange().end'),4)
 drag('rangeEnd',44,1000);close(run('scanRange().end'),4)
 drag('rangeEnd',44,-1000);close(run('scanRange().end'),1)
 run('lock(true)');drag('rangeBand',60,100);close(run('scanRange().start'),0)
 run('lock(false);v.duration=.7;render()')
 close(run('scanRange().end'),.7)
})
test('an untrustworthy preset interval is retried once on another part, never a chosen one',async()=>{
 const {run}=fixture()
 const other=()=>JSON.parse(JSON.stringify(run('otherWindow()')))
 assert.deepEqual(other(),{start:4,length:4})
 run("applyRange({start:5,length:2},'move')")
 assert.equal(other(),null)
 run("clipRanges.set('lv',{start:0,length:4,auto:true})")
 assert.deepEqual(other(),{start:4,length:4})
 run('clipRanges.clear();v.duration=4.2')
 assert.equal(other(),null)
 run(`v.duration=12;calls=[];job=async()=>{calls.push(scanRange('lv').start);throw Error('No complete beat. Select a longer interval.')}`)
 await run('$("analyze").onclick()')
 assert.deepEqual(JSON.parse(run('JSON.stringify(calls)')),[8,4])
})
test('discard obsolete scan output but preserve edited outlines and other chambers',()=>{
 const {run,nodes:n,drag}=fixture()
 run("applyRange({start:10,length:2},'move')")
 run("lvPair={median:45,grade:'red'};study.rv.ed={points:[]}")
 drag('rangeBand',200,-60)
 assert.equal(run('lvPair'),null)
 assert.ok(run('study.rv.ed'))
 n.la.onclick()
 run(`study.la.area={time:1,points:[],auto:true,undo:[{}]};study.ra.area={time:1,points:[],auto:true,undo:[]}
      study.la.scan=study.ra.scan={on:false,samples:[]}`)
 drag('rangeBand',200,-60)
 assert.ok(run('study.la.area'));assert.equal(run('study.ra.area'),undefined)
 assert.equal(run('study.la.scan'),undefined)
 n.ra.onclick();close(run('scanRange().start'),7.08)
 n.lv.onclick();close(run('scanRange().start'),6.94)
})

test('long clips support precise trimming and independent presets',()=>{
 const {nodes:n,run,drag}=fixture(120)
 run("applyRange({start:118,length:2},'move')")
 drag('rangeStart',196,-10)
 close(run('scanRange().length'),2.5)
 drag('rangeBand',220,-196)
 close(run('scanRange().start'),0)
 n.longScan.checked=true;n.longScan.onchange()
 close(run('scanRange().length'),4)
 n.rv.onclick()
 assert.equal(n.longScan.checked,false)
 close(run('scanRange().start'),118)
 n.lv.onclick()
 assert.equal(n.longScan.checked,true)
 close(run('scanRange().start'),0)
})

test('touch controls have separate 44 px targets at phone and desktop widths',async t=>{
 if(!process.env.CI&&!process.env.CHROME_BIN)return t.skip('Run in CI or set CHROME_BIN')
 const {execFileSync}=await import('node:child_process')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const {pathToFileURL}=await import('node:url')
 const dir=fs.mkdtempSync(join(tmpdir(),'pocket-echo-range-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'range.html')
 const fragment=read('index.html').split('<details id=trim>')[1].split('<div id=atrialReview hidden>')[0]
 const code=read('app.js').split('const clipRanges=new Map()')[1].split('let track=null,refresh=null')[0]
 fs.writeFileSync(file,`<!doctype html><meta charset=utf-8><iframe height=700></iframe><output></output>
 <script>
 const frame=document.querySelector('iframe'),doc=frame.contentDocument,failures=[]
 doc.open()
 doc.write(\`<!doctype html><style>${read('style.css')}</style><main><section>
 <span id=proc></span><details id=trim open>${fragment}</section></main>\`)
 doc.close()
 const $=id=>doc.getElementById(id),v={duration:120,currentTime:0,loop:true,pause(){}}
 const plane='a4c',chamber='lv',url='test',stream=null,busy=false,drawing=false,picking=false,scaling=false,saxMarks=null,rvSaving=false
 const isAtrium=()=>false,track=null,stopFollow=()=>{},resetAI=()=>{},resetZoom=()=>{},render=()=>showRange(true)
 let active=''
 const clipRanges=new Map()${code}
 initRange()
 $('rangeRail').setPointerCapture=()=>{}
 function check(width){
  for(const id of ['rangeStart','rangeBand','rangeEnd','rangeReset','rangeLoop','markIn','markOut']){
   const el=$(id),b=el.getBoundingClientRect()
   const hit=doc.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
   if(b.width<43.9||b.height<43.9||!el.contains(hit)||el.scrollWidth>el.clientWidth+1)
    failures.push([width,id,b.width,b.height,hit?.id])
  }
  if(doc.documentElement.scrollWidth>width)failures.push([width,'overflow'])
 }
 for(const width of [320,375,390,430,768,1280]){
  frame.width=width
  clipRanges.clear();render();check(width)
  const b=$('rangeBand').getBoundingClientRect()
  const x=b.x+b.width/2,y=b.y+b.height/2
  const target=doc.elementFromPoint(x,y)
  for(const type of ['pointerdown','pointermove','pointerup']){
   target.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:7,button:0,isPrimary:true,
    clientX:x-(type==='pointerdown'?0:60),clientY:y,bubbles:true}))
  }
  if(scanRange().start>=116||Math.abs(scanRange().length-4)>1e-6)failures.push([width,'touch drag'])
  check(width)
  applyRange({start:0,length:2,loop:true},'move')
  check(width)
 }
 document.querySelector('output').textContent=JSON.stringify(failures)
 </script>`)
 const html=execFileSync(process.env.CHROME_BIN||'google-chrome',['--headless','--disable-background-networking',
  '--no-first-run','--user-data-dir='+dir,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe']})
 assert.equal(html.match(/<output>(.*?)<\/output>/)?.[1],'[]')
})

test('switching chambers while playing restarts the right overlay and preserves paused phases',async()=>{
 const {nodes:n,v,run}=fixture(4)
 run(`
  const outline={points:[{x:12,y:28}],time:2.4,undo:[]}
  study.rv.es={...outline,time:1.5}
  for(const name of ['la','ra']){
   study[name].area=outline
   study[name].scan={start:2.2,step:.2,on:true,peaks:[],samples:[null,{...outline,size:22},null]}
  }
 `)
 await n.play.onclick()
 n.rv.onclick();assert.equal(v.paused,false)
 n.la.onclick();assert.equal(v.paused,false);assert.equal(typeof v.tick,'function')
 const old=v.tick
 n.ra.onclick();assert.notEqual(v.tick,old);assert.equal(v.paused,false)
 n.rv.onclick();assert.equal(v.tick,null);assert.equal(v.paused,false)
 v.pause();n.la.onclick();close(v.currentTime,2.4)
 n.rv.onclick();assert.equal(run('active'),'es');close(v.currentTime,1.5)
 n.ra.onclick();v.currentTime=0
 assert.equal(n.autoRun.textContent,'Play RA track')
 await n.autoRun.onclick()
 close(v.currentTime,2.4);assert.equal(v.paused,false)
 assert.equal(run('active'),'')
 n.rv.onclick();await n.rvRun.onclick()
 assert.match(n.rvStatus.textContent,/stop after sampling/)
 assert.equal(n.quick.inert,false)
 await n.play.onclick();assert.equal(v.paused,false)
})

test('near-touch drag moves one point by finger travel and a tap preserves undo',()=>{
 const {nodes:n,run}=fixture()
 n.rv.onclick();n.ed.onclick()
 n.loupe.getContext=n.c.getContext;n.loupe.style={}
 n.c.getBoundingClientRect=()=>({left:5,top:10,width:312,height:240})
 const touch=x=>({isPrimary:true,pointerType:'touch',pointerId:1,clientX:x,clientY:60})
 const tap=x=>{n.c.onpointerdown(touch(x));n.c.onpointerup()}
 tap(55);tap(75)
 assert.equal(run('traces.ed.points.length'),1)
 assert.equal(run('traces.ed.undo.length'),1)
 n.c.onpointerdown(touch(75));n.c.onpointermove(touch(80));n.c.onpointerup()
 close(run('traces.ed.points[0].x'),110)
 n.undo.onclick();close(run('traces.ed.points[0].x'),100)
 n.addPoint.onclick();tap(60)
 assert.equal(run('traces.ed.points.length'),2)
 assert.equal(run('addNext'),false)
})
