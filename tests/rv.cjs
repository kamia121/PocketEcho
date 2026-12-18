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
const parts=JSON.parse(fs.readFileSync('dist/rv.json'))
assert.equal(parts.length,8)
context.item=Buffer.concat(parts.map(e=>{const part=fs.readFileSync('dist/'+e.name);assert.equal(require('crypto').createHash('sha256').update(part).digest('hex'),e.sum);return part}))
pack['rv.onnx']=vm.runInContext('new Uint8Array(item)',context)
const data=exec('ffmpeg',['-loglevel','error','-i','pipe:0','-vf','fps=12,crop=min(iw\\,ih)*0.8:min(iw\\,ih)*0.8,scale=112:112,format=gray','-f','rawvideo','pipe:1'],{input:read(clip,'6e6ace9c256460962d53ec440fb9e7ab07047550a1a3390cc4ec4f1f742ec19a','c1.ogv'),maxBuffer:8e6})
const frames=Buffer.alloc(24*12544)
for(let i=0;i<frames.length;i++){const u=i%112,v=Math.floor(i/112)%112;frames[i]=u+v>67&&u-v<67?data[i%data.length]:0}
context.importScripts=()=>vm.runInContext(fs.readFileSync('dist/ort.wasm.min.js','utf8'),context,{importModuleDynamically:imp})
let last,progress=0
context.postMessage=d=>{last=d;if(d.type==='progress')progress++}
vm.runInContext(fs.readFileSync('dist/worker.js','utf8'),context,{importModuleDynamically:imp})
async function send(input){context.input=input;await vm.runInContext('onmessage({data:input})',context);return last}
;(async()=>{
 assert.equal((await send({type:'boot',rv:true,pack})).type,'ready',last?.message)
 const d=await send({type:'rv',T:24,data:frames})
 assert.ok(d.result,d.message)
 const masks=d.result.masks
 console.log(masks.map(m=>m?.size))
 assert.equal(progress,24)
 assert.ok(masks.filter(m=>m?.points.length===18).length>=8)
 const ui=vm.createContext({location:{pathname:'/'}})
 vm.runInContext(fs.readFileSync('dist/app.js','utf8').split('function square')[0]+fs.readFileSync('dist/chambers.js','utf8'),ui)
 const pair=ui.pickRV(masks,12)
 const [ed,es]=[pair.i,pair.j].map(i=>ui.measure(masks[i].points,false))
 assert.ok(pair.i<pair.j&&ed>es&&es>0)
 assert.throws(()=>ui.pickRV(Array(24).fill(null),12))
 console.log('RV pair',pair.i,pair.j,'area change',100*(ed-es)/ed)
 const blank=await send({type:'rv',T:1,data:Buffer.alloc(12544)})
 assert.equal(blank.result.masks[0],null)
 // Compact must run with the bundled v1 file alone and no dedicated bytes.
 context.item=fs.readFileSync('dist/atria.bin')
 const small={'compactRV.onnx':vm.runInContext('new Uint8Array(item)',context)}
 assert.equal((await send({type:'boot',special:'compactRV',pack:small})).type,'ready',last?.message)
 progress=0
 const compact=await send({type:'compactRV',T:24,data:frames})
 assert.ok(compact.result,compact.message)
 assert.equal(progress,24)
 const compactMasks=compact.result.masks
 assert.ok(compactMasks.filter(m=>m?.points.length===18&&m.rim.length===90).length>=8)
 const p=ui.pickRV(compactMasks,12)
 assert.ok(p.i<p.j&&compactMasks[p.i].size>compactMasks[p.j].size)
 const flat=await send({type:'compactRV',T:2,data:Buffer.concat([Buffer.alloc(12544),Buffer.alloc(12544,180)])})
 assert.ok(flat.result.masks.length===2&&flat.result.masks.every(m=>m===null))
 console.log('Compact RV pair and blank controls passed')
 if(process.env.FIXTURES)fs.writeFileSync(process.env.FIXTURES+'/rvtest.json',JSON.stringify(masks))
})().catch(e=>{console.error(e);process.exitCode=1})
