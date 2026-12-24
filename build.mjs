import {readFileSync as read,writeFileSync as write,cpSync,readdirSync,rmSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const hash=data=>createHash('sha256').update(data).digest('hex')
const checks=JSON.parse(read('checksums.json'))
const sizes={'beatfinder.onnx':2132650,'beattracer.onnx':10206418,'frametracer.onnx':5782508}
const upstream='https://raw.githubusercontent.com/gowthamaanp/simpsonef/b78e18dc0371458f59a6b3df7089c60c7e797cbf/docs/models/'
rmSync('dist',{recursive:true,force:true})
cpSync('public','dist',{recursive:true,filter:p=>!p.endsWith('.DS_Store')})
if(process.env.ATRIA_FILE){
 const data=read(process.env.ATRIA_FILE)
 if(hash(data)!=='cfda53294a362706c52855bceb9cfc90cf7822ab00ee10170851a4b8a7369fb4')throw Error('Unexpected atrial checkpoint')
 write('dist/atria.bin',data)
 const second=read(process.env.ATRIA2_FILE)
 if(hash(second)!=='94f8d49a1309533d55448a06a03044ef848d1d7d9d402bc66d06939c6fc3bb5e')throw Error('Unexpected second atrial checkpoint')
 write('dist/atria2.bin',second)
}
for(const [model, count] of [['rv',8],['plax',7]]){
 const folder=process.env[model.toUpperCase()+'_DIR'],chunks=[]
 if(folder)for(let i=0;i<count;i++){
  const name=model+'-'+i+'.bin',data=read(folder+'/'+name)
  chunks.push({name,size:data.length,sum:hash(data)})
  write('dist/'+name,data)
 }
 write('dist/'+model+'.json',JSON.stringify(chunks))
}
const entries=[]
for(const name of readdirSync('dist').sort()){
 if(/^(rv|plax)-\d+\.bin$/.test(name))continue
 if(!/^(atria2?\.bin|plax\.json|rv\.json|motion\.js|mmode\.js|clip-review\.js|viewer\.js|chambers\.js|depth\.css|depth\.js|edges\.js|index\.html|manifest\.webmanifest|icon\.png|style\.css|.*LICENSE[\w.-]*|ort[\w.-]+|app\.js|worker\.js)$/.test(name))throw Error(name)
 const data=read('dist/'+name),sum=hash(data)
 if(checks[name]&&checks[name]!==sum)throw Error('Invalid runtime '+name)
 entries.push({name,url:name,size:data.length,sum})
}
for(const [name,size] of Object.entries(sizes))entries.push({name,url:upstream+name,size,sum:checks[name]})
const sw=read('src/sw.js','utf8')
const id=hash(sw+JSON.stringify(entries)).slice(0,16)
write('dist/sw.js','const id='+JSON.stringify(id)+', entries='+JSON.stringify(entries)+';\n'+sw)
console.log('PocketEcho build',id)

// Build the isolated rehearsal only after the homepage cache manifest is finalized.
await import('./tools/build-study.mjs')

// Keep the comparison separate from both viewer manifests.
const comparison={}
mkdirSync('dist/compare')
for(const file of ['compare.mjs','index.html','ratings.mjs','style.css']){
 const data=read('compare/'+file)
 comparison[file]=hash(data)
 write('dist/compare/'+file,data)
}
const assets=JSON.stringify(comparison)
const worker=read('compare/sw.js','utf8')
write('dist/compare/sw.js','const assets='+assets+',revision="'+hash(assets+worker)+'";\n'+worker)

// Build the fellows' app from the same audited viewer assets in a separate scope.
const {buildCandidate}=await import('./tools/build-rc.mjs')
buildCandidate(entries,sw)
