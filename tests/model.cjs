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
 const data=name.endsWith('.onnx')?read('https://raw.githubusercontent.com/gowthamaanp/simpsonef/b78e18dc0371458f59a6b3df7089c60c7e797cbf/docs/models/'+name,hash,'ort/'+name):fs.readFileSync('dist/'+name)
 context.bytesIn=data
 pack[name]=vm.runInContext('new Uint8Array(bytesIn)',context)
}
const data=exec('ffmpeg',['-loglevel','error','-i','pipe:0','-vf','fps=50,scale=112:112:force_original_aspect_ratio=decrease,pad=112:112:(ow-iw)/2:(oh-ih)/2,format=gray','-f','rawvideo','pipe:1'],{input:read(clip,'6e6ace9c256460962d53ec440fb9e7ab07047550a1a3390cc4ec4f1f742ec19a','c1.ogv'),maxBuffer:8e6})
const frames=Buffer.alloc(150*12544)
for(let i=0;i<frames.length;i++)frames[i]=data[i%data.length]
context.importScripts=()=>vm.runInContext(fs.readFileSync('dist/ort.wasm.min.js','utf8'),context,{importModuleDynamically:imp})
let last,progress=0
context.postMessage=d=>{last=d;if(d.type==='progress')progress++}
vm.runInContext(fs.readFileSync('dist/worker.js','utf8'),context,{importModuleDynamically:imp})
async function send(input){context.input=input;await vm.runInContext('onmessage({data:input})',context);return last}
;(async()=>{
 assert.equal((await send({type:'boot',pack})).type,'ready',last?.message)
 const preview=await send({type:'border',data:frames.subarray(0,13*12544),seq:23})
 assert.equal(preview.type,'border',preview.message)
 assert.equal(preview.seq,23)
 assert.equal(preview.points.length,84)
 assert.ok(preview.points.every(Number.isFinite))
 assert.equal(preview.ef,undefined)
 for(const input of [frames,Buffer.alloc(50*12544)]){
  const {result,reason}=await send({type:'recorded',T:input.length/12544,data:input})
  if(input!==frames&&!result){
   assert.match(reason,/No complete beat/)
   continue
  }
  assert.ok(result&&Number.isFinite(result.ef),reason)
  console.log(result.ef,result.grade,result.reason)
  if(input!==frames){
   assert.match(result.reason,/blank or frozen/)
   assert.equal(result.wall,undefined)
  }else{
   assert.ok(result.beats.length&&progress>10)
   assert.equal(result.wall.valid.length,150)
   assert.ok(result.wall.valid.some(depth=>depth===20))
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1})
