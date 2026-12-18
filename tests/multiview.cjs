const vm=require('node:vm'),fs=require('node:fs'),{resolveObjectURL}=require('node:buffer')

const blobs=new Map()
async function mod(id){
 if(blobs.has(id))return blobs.get(id)
 const src=await resolveObjectURL(id).text()
 const m=new vm.SourceTextModule(src,{context,identifier:id,initializeImportMeta(meta){meta.url=id}})
 blobs.set(id,m)
 return m
}
async function imp(id){const m=await mod(id);await m.link(mod);await m.evaluate();return m}
const context=vm.createContext({console,TextDecoder,TextEncoder,atob,URL,Blob,performance,setTimeout,clearTimeout,navigator:{hardwareConcurrency:4},location:{href:'file:///PocketEcho.html',origin:'null'},fetch:()=>{throw Error('No network permitted')}})
vm.runInContext('window=self=globalThis;',context)

delete context.document
const clip='https://upload.wikimedia.org/wikipedia/commons/7/76/Cardiogenic-shock-following-administration-of-propofol-and-fentanyl-in-a-healthy-woman-a-case-report-1752-1947-5-382-S3.ogv'
const {execFileSync:exec}=require('node:child_process'),assert=require('node:assert/strict')
function read(url,hash,local){
 const data=process.env.FIXTURES?fs.readFileSync(process.env.FIXTURES+'/'+local):exec('curl',['--retry','2','-fsSL','--max-time','90',url],{maxBuffer:15e6})
 assert.equal(require('crypto').createHash('sha256').update(data).digest('hex'),hash)
 return data
}
const pack={}
for(const [name,hash] of Object.entries(require('../checksums.json'))){
 if(name.endsWith('.onnx'))continue
 const data=fs.readFileSync('dist/'+name)
 context.bytesIn=data
 pack[name]=vm.runInContext('new Uint8Array(bytesIn)',context)
}
const parts=JSON.parse(fs.readFileSync('dist/plax.json'))
assert.equal(parts.length,7)
context.item=Buffer.concat(parts.map(e=>{const part=fs.readFileSync('dist/'+e.name);assert.equal(require('crypto').createHash('sha256').update(part).digest('hex'),e.sum);return part}))
pack['plax.onnx']=vm.runInContext('new Uint8Array(item)',context)
context.importScripts=()=>vm.runInContext(fs.readFileSync('dist/ort.wasm.min.js','utf8'),context,{importModuleDynamically:imp})
let last,progress=0
context.postMessage=d=>{last=d;if(d.type==='progress')progress++}
vm.runInContext(fs.readFileSync('dist/worker.js','utf8'),context,{importModuleDynamically:imp})
async function send(input){context.input=input;await vm.runInContext('onmessage({data:input})',context);return last}
;(async()=>{
 const runtime={...pack}
 delete runtime['plax.onnx']
 context.atrial=fs.readFileSync('dist/atria.bin')
 runtime['atria.onnx']=vm.runInContext('new Uint8Array(atrial)',context)
 context.second=fs.readFileSync('dist/atria2.bin')
 runtime['atriav2.onnx']=vm.runInContext('new Uint8Array(second)',context)
 assert.equal((await send({type:'boot',special:'atria',pack:runtime})).type,'ready',last?.message)
 const blank=await send({type:'atria',T:1,data:Buffer.alloc(12544)})
 assert.ok(blank.result,blank.message)
 assert.ok(!blank.result.masks[0].la&&!blank.result.masks[0].ra)
 const cine=exec('ffmpeg',['-loglevel','error','-i','pipe:0','-vf','fps=24,crop=min(iw\\,ih):min(iw\\,ih),scale=112:112,format=gray','-f','rawvideo','pipe:1'],{input:read(clip,'6e6ace9c256460962d53ec440fb9e7ab07047550a1a3390cc4ec4f1f742ec19a','c1.ogv'),maxBuffer:8e6})
 const masks=(await send({type:'atria',T:cine.length/12544,data:cine})).result.masks
 const ui=vm.createContext({location:{pathname:'/'}})
 vm.runInContext(fs.readFileSync('dist/app.js','utf8').split('function square')[0]+fs.readFileSync('dist/chambers.js','utf8'),ui)
 for(const k of ['la','ra']){
  const idx=ui.peakArea([...masks,...masks],k)
  console.log(k,'usable frames',masks.filter(m=>m[k]).length,'peak',idx)
  assert.ok(idx>=0&&ui.measure(masks[idx%masks.length][k].points,false)>0)
 }
 if(process.env.HELDOUT){
  const raw=fs.readFileSync(process.env.HELDOUT),T=raw.length/25088,data=Buffer.alloc(T*12544)
  for(let i=0;i<T;i++)raw.copy(data,i*12544,i*25088,i*25088+12544)
  // These are independent labeled stills, never track between them.
  const test=(await send({type:'atria',T,data,seriesLength:1})).result.masks
  assert.ok(test.every(m=>!m.la?.matches&&!m.ra?.matches))
  for(const [k,label] of [['la',2],['ra',3]]){
   const errors=[],baseline=[]
   test.forEach((m,i)=>{
    const initial=m[k]&&ui.measure(m[k].original,false)
    const area=m[k]&&ui.measure(m[k].points,false)||initial
    if(!area)return
    const truth=raw.subarray(i*25088+12544,(i+1)*25088).filter(x=>x===label).length
    if(initial)baseline.push(Math.abs(initial/truth-1)*100)
    errors.push(Math.abs(area/truth-1)*100)
   })
   baseline.sort((a,b)=>a-b)
   console.log(k,'baseline median and p90',baseline[Math.floor(baseline.length*.5)],baseline[Math.floor(baseline.length*.9)],'hinges',test.filter(m=>m[k]?.hinges).length)
   errors.sort((a,b)=>a-b)
   console.log(k,errors.length,'of',T,'absolute percent area error, median and p90',errors[Math.floor(errors.length*.5)],errors[Math.floor(errors.length*.9)])
  }
 }
 const sample='Sample_PLAX_Video.mp4'
 const input=read('https://huggingface.co/Jeff4899/202509_PLAX_EF/resolve/518c5d3fd52b2627d4f8a43c46f0f411f36293a5/'+sample,'98eacc04cff83cb24352b78c08f1b3d72cf36e0eb4d6ceb2c77d8cd0888798fc',sample)
 const data=exec('ffmpeg',['-loglevel','error','-i','pipe:0','-vf','select=not(mod(n\\,2)),format=rgb24','-fps_mode','passthrough','-f','rawvideo','pipe:1'],{input,maxBuffer:8e6})
 const frames=Buffer.alloc(64*12544*3)
 data.copy(frames)
 assert.equal((await send({type:'boot',special:'plax',pack})).type,'ready',last?.message)
 const output=await send({type:'plax',data:frames})
 assert.ok(output.result,output.message)
 console.log('Published PLAX example',output.result.ef)
 assert.ok(Math.abs(output.result.ef-55.3)<1)
})().catch(e=>{console.error(e);process.exitCode=1})
