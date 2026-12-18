import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
const read=file=>fs.readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
function fixture(){
 const el={},noop=()=>{},events={}
 for(const [,id] of read('index.html').matchAll(/ id=(\w+)/g))
  el[id]={id,style:{setProperty:noop},classList:{toggle:noop},removeAttribute:noop,setAttribute:noop,replaceChildren:noop}
 const {v,c,viewport:vp}=el
 const g=new Proxy({getImageData:()=>({data:new Uint8Array(50176)})},{get:(t,k)=>t[k]||noop})
 const canvas=()=>({getContext:()=>g})
 Object.assign(c,canvas(),{width:640,height:480,getBoundingClientRect(){
  const {width,height,top,left}=el.mediaPlane.style
  return {width:parseFloat(width),height:parseFloat(height),left:parseFloat(left),top:parseFloat(top)}
 }})
 Object.assign(el.loupe,canvas())
 el.screen.addEventListener=(type,fn)=>events[type]=fn
 Object.assign(vp,{clientWidth:320,clientHeight:600,getBoundingClientRect:()=>({left:0,top:0})})
 Object.assign(v,{duration:5,videoWidth:640,videoHeight:480,currentTime:0,paused:true,pause:noop,load:noop,addEventListener:noop})
 const env=vm.createContext({navigator:{standalone:true},matchMedia:()=>({matches:true}),window:{},
  location:{protocol:'https:',pathname:'/',href:'https://example.org/'},performance,URL,Blob,
  setTimeout,clearTimeout,clearInterval,setInterval,cancelAnimationFrame:noop,Option:class{},
  document:{createElement:canvas,getElementById:id=>el[id]}})
 const run=code=>vm.runInContext(code,env)
 for(const file of ['motion','chambers','viewer','app'])run(read(file+'.js'))
 run("load(new Blob([]));bar.max=v.duration;readSector=()=>({box:{x:80,y:0,side:480}});render()")
 const send=(type,x=160,y=300,id=1)=>vp['onpointer'+type]({type:'pointer'+type,pointerType:'touch',pointerId:id,
  clientX:x,clientY:y,isPrimary:id===1,preventDefault:noop})
 const tap=(x,y)=>{send('down',x,y);send('up',x,y)}
 el.ra.onclick();el.area.onclick();el.expandView.onclick()
 return {el,v,vp,run,events,send,tap,box:()=>run('viewer.box'),points:()=>run('traces.area.points')}
}
test('full-screen atrial focus, native coordinates, edit, undo and deliberate insertion',()=>{
 const {el,tap,send,box,points,run}=fixture()
 const b=box()
 assert.ok(b.zoom>1.5)
 const x=(160-b.left)/b.scale,y=(300-b.top)/b.scale
 assert.ok(x<320&&y>=240)
 send('down');assert.equal(el.loupe.hidden,false)
 assert.equal(points().length,0)
 send('up');assert.equal(points().length,1)
 assert.ok(Math.abs(points()[0].x-x)<.001&&Math.abs(points()[0].y-y)<.001)
 send('down',170);send('move',180);send('up',180)
 assert.ok(Math.abs(points()[0].x-x-10/b.scale)<.001)
 el.railUndo.onclick();assert.ok(Math.abs(points()[0].x-x)<.001)
 el.railAdd.onclick();tap(169,300);assert.equal(points().length,2)
 tap(230,355);assert.equal(points().length,3)
 assert.equal(b.left,box().left);assert.equal(b.zoom,box().zoom)
 el.focusView.onclick();assert.equal(box().zoom,1)
 el.focusView.onclick();assert.ok(box().zoom>1)
 el.expandView.onclick();el.la.onclick();el.area.onclick();el.expandView.onclick()
 assert.ok((160-box().left)/box().scale>320)
 run('viewer.manual=null');el.flipAtria.checked=true;run('render()')
 assert.ok((160-box().left)/box().scale<320)
})
test('pinching, pan, canceled touches, playback and rotation never place points',()=>{
 const {el,vp,send,box,points,v,tap}=fixture()
 const zoom=box().zoom
 send('down',120);send('down',200,300,2);send('move',240,300,2)
 send('up',240,300,2);send('up',120)
 assert.ok(box().zoom>zoom)
 assert.equal(el.loupe.hidden,true)
 el.railMode.onclick();const left=box().left
 send('down');send('move',140);send('up',140)
 assert.notEqual(box().left,left)
 el.railMode.onclick();send('down');send('cancel')
 send('down');vp.clientWidth=410;send('up')
 v.paused=false;tap();v.paused=true;v.seeking=true;tap()
 v.seeking=false;v.currentTime=1;tap()
 assert.equal(points().length,0)
})
test('long press suppression is scoped to the viewer',()=>{
 const {events}=fixture()
 for(const type of ['selectstart','contextmenu','dragstart']){
  let blocked=false
  events[type]({preventDefault(){blocked=true}})
  assert.ok(blocked)
 }
 assert.match(read('style.css'),/#screen,#screen \*\{[^}]*-webkit-user-select:none[^}]*-webkit-touch-callout:none/)
})
test('Full frame stays below zoom controls without moving the plus button',t=>{
 if(!process.env.CI&&!process.env.CHROME_BIN)return t.skip('Set CHROME_BIN for headless Chrome')
 const dir=fs.mkdtempSync(join(tmpdir(),'pe-zoom-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'reset.html')
 const html='<!doctype html><style>'+read('style.css')+'</style><body><header>'+read('index.html').split('<header>')[1].split('<script')[0]
 fs.writeFileSync(file,`<!doctype html><iframe></iframe><output></output><script>
 const f=document.querySelector('iframe'),d=f.contentDocument,fail=[]
 d.open();d.write(${JSON.stringify(html)});d.close()
 const el=id=>d.getElementById(id)
 el('screen').hidden=false;el('screen').classList.add('cinema')
 for(const [w,h] of [[320,568],[390,844],[667,320],[844,390]]){
  f.width=w;f.height=h
  el('focusView').hidden=true
  const a=el('zoomIn').getBoundingClientRect()
  el('focusView').textContent='Full frame';el('focusView').hidden=false
  const b=el('zoomIn').getBoundingClientRect(),r=el('focusView').getBoundingClientRect()
  if(a.top!==b.top||a.left!==b.left||r.top<=b.bottom||r.bottom>h||r.bottom<h-20||
    !el('focusView').contains(d.elementFromPoint(r.left+15,r.top+15)))fail.push([w,h,r.top,b.top])
 }
 document.querySelector('output').textContent=JSON.stringify(fail)
 </script>`)
 const dom=execFileSync(process.env.CHROME_BIN||'google-chrome',['--headless','--disable-background-networking',
  '--no-first-run','--user-data-dir='+dir,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:30000})
 assert.equal(dom.match(/<output>(.*?)<\/output>/)?.[1],'[]')
})
