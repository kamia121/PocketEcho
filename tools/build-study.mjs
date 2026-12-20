import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const hash=data=>createHash('sha256').update(data).digest('hex')
const checks=JSON.parse(readFileSync('checksums.json'))
const dest='dist/study/'
mkdirSync(dest,{recursive:true})
const hashes={}
function copy(folder,n){
  const data=readFileSync(folder+'/'+n)
  hashes[n]=hash(data)
  if(checks[n]&&checks[n]!==hashes[n])throw Error('Unexpected study asset '+n)
  writeFileSync(dest+n,data)
}
for(const n of ['index.html','paired.html','paired.mjs','visual.mjs','motion.mjs','runtime.mjs','review.mjs','analysis.mjs',
  'fixed.mjs','glare.js','mark.svg','pocket33.mjs','pocket40.mjs','store.mjs','style.css','manifest.webmanifest'])copy('study',n)
for(const n of ['worker.js','depth.js','depth.css','edges.js','ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm',
  'LICENSE-ORT.txt','LICENSE-SimpsonEF.txt','MODEL_LICENSE.md'])copy('public',n)
const source='https://raw.githubusercontent.com/gowthamaanp/simpsonef/b78e18dc0371458f59a6b3df7089c60c7e797cbf/docs/models/'
for(const n of ['frametracer.onnx','beatfinder.onnx','beattracer.onnx'])hashes[n]=checks[n]
const sw=readFileSync('study/sw.js','utf8')
const identity={tag:'4.3-rc.10',mode:'rehearsal',hashes,source,installer:hash(sw),
  setupHash:'2634b64675205e4d6af68a0d936af5d4502ff3b73ab873c96c0f51c1951fd68b'}
const id=hash(JSON.stringify(identity))
writeFileSync(dest+'build.json',JSON.stringify({...identity,id}))
writeFileSync(dest+'sw.js','const expected='+JSON.stringify(id)+';\n'+sw)
console.log('Study build',id)
