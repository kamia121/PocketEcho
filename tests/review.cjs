const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const el={},html=fs.readFileSync('dist/index.html','utf8')
for(const [,id] of html.matchAll(/ id=(\w+)/g))el[id]={removeAttribute(){},classList:{toggle(){}},clientWidth:624,clientHeight:480,getBoundingClientRect:()=>({left:0,top:0})}
el.c.getContext=()=>new Proxy({},{get:()=>()=>{}})
Object.assign(el.v,{videoWidth:624,videoHeight:480,currentTime:0,duration:3.92,paused:true,pause(){},load(){},removeAttribute(){},addEventListener(){}})
el.beats.replaceChildren=()=>{};const sandbox=vm.createContext({navigator:{standalone:true},matchMedia:()=>({matches:true}),cancelAnimationFrame(){},clearInterval(){},setInterval(){},document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){},getImageData:()=>({data:new Uint8Array(50176)})})}),getElementById:id=>el[id]},window:{},location:{href:'https://example.org/',protocol:'https:'},URL})
Object.assign(sandbox,{performance,Blob,setTimeout,clearTimeout,Option:class{}})
el.beats.replaceChildren=()=>el.beats.options=[]
el.beats.appendChild=o=>el.beats.options.push(o)
for(const k of ['ED','ES'])el[k].getContext=el.c.getContext
const pair=(ef,flag)=>({ed:2,es:20,ef,flag,drawable:true,pointsED:Array(84).fill(20),pointsES:Array(84).fill(25),issues:flag?['Review ED']:[]})
sandbox.output={ef:60,grade:'red',reason:'Review ED',passed:2,screened:59,first:1,beats:[pair(83,true),pair(58,false),pair(60,false)]}
vm.runInContext(fs.readFileSync('dist/app.js','utf8'),sandbox)
vm.runInContext("load(new Blob([]));moveTo=async t=>{v.currentTime=t};job=async()=>output",sandbox)
el.v.duration=1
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
 assert.equal(el.median.textContent,'Raw LV EF 60.0%')
 el.clearAll.onclick()
 assert.equal(el.selection.textContent,'')
 assert.equal(el.includePair.onclick,null)
 console.log('Pair review edits and discard passed')
})().catch(e=>{console.error(e);process.exitCode=1})
