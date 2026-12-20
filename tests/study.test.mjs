import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {compareWidths,usable} from '../study/motion.mjs'
import {validCode,code} from '../study/store.mjs'
import {sample} from '../study/analysis.mjs'
import {setup} from '../study/runtime.mjs'
test('wall motion indexes three matching chords and distinguishes expansion',()=>{
 const frame=(w)=>{const a=new Array(84).fill(50);for(let i=1;i<=20;i++){a[i*2]=45-w/2;a[(41-i)*2]=45+w/2}return a}
 const b={pointsED:frame(30),pointsES:frame(20),ed:0,es:25,ef:52,drawable:true}
 const r={ef:52,beats:[b,b],T:100,grade:'yellow',passed:2}
 assert.equal(usable(r,false).length,2)
 for(const v of compareWidths(b)){assert.equal(v.delta,10);assert(Math.abs(v.percent-100/3)<1e-9)}
 assert.equal(compareWidths({...b,pointsED:frame(10)})[1].percent,-100)
 assert.throws(()=>compareWidths({...b,pointsED:frame(0)}))
 for(const error of [{grade:'red'},{reason:'Possible blank or frozen input'},{passed:0},{ef:NaN},{beats:[b]}])
   assert.equal(usable({...r,...error},false).length,0)
 assert.equal(usable(r,true).length,0)
})
test('scope, offline inventory and study-only setup',async()=>{
 const build=JSON.parse(read('dist/study/build.json'))
 const {id,...meta}=build
 assert.equal(id,createHash('sha256').update(JSON.stringify(meta)).digest('hex'))
 assert(!read('dist/sw.js','utf8').includes('study/'))
 assert.equal(read('dist/index.html','utf8'),read('public/index.html','utf8'))
 assert(!readdirSync('dist/study').some(n=>/model\.json|\.pem$|\.npz$|\.peclip$|\.mp4$|\.onnx$|\.csv$/i.test(n)))
 for(const [name,hash] of Object.entries(meta.hashes)){
   if(name.endsWith('.onnx'))assert.equal(hash,JSON.parse(read('checksums.json'))[name])
   else assert.equal(createHash('sha256').update(read('dist/study/'+name)).digest('hex'),hash)
 }
 assert.equal(read('dist/study/manifest.webmanifest','utf8').includes('"scope":"./"'),true)
 await assert.rejects(setup(new Blob(['{}']),build),/does not match/)
})
test('enrollment codes and invalid sampling',()=>{
 const c=code()
 assert(validCode(c)&&!validCode(c.slice(0,-2)+'99'))
 const a=Array.from({length:50},()=>({gray:new Uint8Array(12544),hot:false})),t=a.map((_,i)=>i/50)
 assert.equal(sample(a,t,1).status,'blank_or_frozen')
 assert.equal(sample(a,t,.5).status,'too_short')
 assert.equal(sample(a,t.map(v=>v+.3),1).status,'sampling_gap')
})
