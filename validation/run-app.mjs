// Run PocketEcho's recorded LV EF analysis on a folder of clips in a real browser, one clip per page load.
// The app is served unmodified from dist. Results come from the same job() call the Analyze button makes.
//
// Usage: node validation/run-app.mjs --clips <dir> --out <results.jsonl> [options]
//   --dist dist            built app folder (run node build.mjs first)
//   --models <dir>         serve beatfinder/beattracer/frametracer.onnx from this folder instead of GitHub
//   --channel chrome       Playwright browser channel. Use chrome on macOS for H.264 MP4; omit for bundled Chromium (VP9 WebM)
//   --crop suggest|full|sector   suggest presses Suggest crop (default), full uses the whole frame,
//                          sector uses the ultrasound region from manifest.jsonl
//   --long                 tick Long scan (first 4 s instead of last 2 s)
//   --jobs 2               pages analysed in parallel
//   --profile <dir>        browser profile kept between runs so models are saved once
//   --limit N              stop after N new clips
import {createServer} from 'node:http'
import {readFileSync,existsSync,readdirSync,appendFileSync,mkdirSync} from 'node:fs'
import {join,extname,resolve,basename} from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
// require() also finds a global or NODE_PATH install of playwright.
const {chromium}=createRequire(import.meta.url)('playwright')

const args=process.argv.slice(2),opt=k=>{const i=args.indexOf('--'+k);return i<0?null:(args[i+1]&&!args[i+1].startsWith('--')?args[i+1]:true)}
const clipsDir=opt('clips'),out=opt('out')
if(!clipsDir||!out){console.error('Usage: node validation/run-app.mjs --clips <dir> --out <results.jsonl> [--channel chrome] [--crop suggest|full|sector] [--jobs N]');process.exit(2)}
const dist=resolve(opt('dist')||'dist'),models=opt('models')&&resolve(opt('models')),crop=opt('crop')||'suggest'
const jobs=Number(opt('jobs')||1),limit=Number(opt('limit')||Infinity),profile=resolve(opt('profile')||join(clipsDir,'.pe-profile'))
if(!['suggest','full','sector'].includes(crop))throw Error('Unknown crop mode '+crop)

const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.webmanifest':'application/manifest+json','.png':'image/png','.onnx':'application/octet-stream','.bin':'application/octet-stream'}
const swSource=readFileSync(join(dist,'sw.js'),'utf8'),build=swSource.match(/const id="([0-9a-f]+)"/)?.[1]
// Point the three upstream model URLs at local copies. The service worker still checks size and SHA-256.
const sw=models?swSource.replace(/"url":"https:\/\/raw\.githubusercontent\.com\/[^"]+\/(\w+\.onnx)"/g,'"url":"local-models/$1"'):swSource
const server=createServer((req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://x').pathname)
 let file,body
 if(path==='/sw.js')body=sw
 else if(models&&path.startsWith('/local-models/'))file=join(models,basename(path))
 else file=join(dist,path==='/'?'index.html':path.slice(1))
 if(file&&(!file.startsWith(dist)&&!(models&&file.startsWith(models))||!existsSync(file))){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':types[extname(file||'x.js')]||'application/octet-stream','Cache-Control':'no-store'})
 res.end(body??readFileSync(file))
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const home='http://127.0.0.1:'+server.address().port+'/'

// Clips: manifest.jsonl from dicom-video.mjs when present, otherwise every video file in the folder.
const manifestPath=join(clipsDir,'manifest.jsonl')
const manifest=existsSync(manifestPath)?readFileSync(manifestPath,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).filter(m=>!m.error):
 readdirSync(clipsDir).filter(f=>/\.(mp4|webm|mov|m4v|ogv)$/i.test(f)).sort().map(f=>({clip:f.replace(/\.[^.]+$/,''),file:f}))
mkdirSync(resolve(out,'..'),{recursive:true})
const done=new Set(existsSync(out)?readFileSync(out,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).filter(r=>!r.harnessError).map(r=>r.clip):[])
const queue=manifest.filter(m=>!done.has(m.clip)).slice(0,limit)
console.log(`PocketEcho build ${build} · ${queue.length} clips to run · ${done.size} already done · crop ${crop}`)

const context=await chromium.launchPersistentContext(profile,{channel:opt('channel')||undefined,headless:!opt('headed'),viewport:{width:900,height:1400}})
const browserVersion=context.browser()?.version()??(await (await context.newPage()).evaluate(()=>navigator.userAgent))

async function ready(page){
 await page.goto(home)
 await page.waitForFunction(()=>/Saved in this browser|Ready offline/.test(document.getElementById('offline')?.textContent||''),null,{timeout:300000})
}
async function analyse(page,m){
 const t0=Date.now()
 await ready(page)
 await page.setInputFiles('#file',join(clipsDir,m.file))
 await page.waitForFunction(()=>{const v=document.getElementById('v');return v.readyState>=2&&v.videoWidth>0&&Number.isFinite(v.duration)},null,{timeout:60000})
 const video=await page.evaluate(()=>({w:v.videoWidth,h:v.videoHeight,duration:v.duration}))
 if(opt('long'))await page.evaluate(()=>{const b=document.getElementById('longScan');if(!b.checked)b.click()})
 if(crop==='suggest'){
  await page.evaluate(()=>document.getElementById('suggest').click())
  await page.waitForFunction(()=>/Preview crop applied|No clear crop|Motion check failed/.test(document.getElementById('trackinfo').textContent),null,{timeout:120000})
 }else if(crop==='sector'){
  if(!m.sector)throw Error('No ultrasound region in manifest')
  const s=m.sector
  await page.evaluate(z=>{region=z;render()},{x:s.x0,y:s.y0,w:s.x1-s.x0,h:s.y1-s.y0})
 }
 const cropInfo=await page.evaluate(()=>({region,trackinfo:document.getElementById('trackinfo').textContent}))
 // Keep the raw worker result. The page may still downgrade the grade for glare or stabilization.
 await page.evaluate(()=>{window.__pe=null;const orig=job;job=function(data,...rest){const p=orig(data,...rest);if(data)p.then(r=>{window.__pe=r},e=>{window.__pe={error:e.message}});return p}})
 await page.evaluate(()=>document.getElementById('analyze').click())
 await page.waitForFunction(()=>/Complete ·|No EF/.test(document.getElementById('state').textContent)||window.__pe?.error,null,{timeout:300000})
 return await page.evaluate(({m,video,cropInfo,t0})=>{
  const r=window.__pe||{},text=id=>document.getElementById(id).textContent
  return {clip:m.clip,file:m.file,video,crop:cropInfo.region,cropNote:cropInfo.trackinfo,
   ef:Number.isFinite(r.ef)?r.ef:null,screened:Number.isFinite(r.screened)?r.screened:null,workerGrade:r.grade??null,
   pageGrade:document.getElementById('median').className||null,reason:r.reason??r.error??null,
   pairs:r.beats?.length??0,passed:r.passed??null,first:r.first??null,
   beats:(r.beats||[]).map(b=>({ed:b.ed,es:b.es,ef:Number.isFinite(b.ef)?b.ef:null,flag:!!b.flag,issues:b.issues})),
   median:text('median'),agreement:text('agreement'),selection:text('selection'),state:text('state'),seconds:(Date.now()-t0)/1000}
 },{m,video,cropInfo,t0})
}

const meta={build,browser:browserVersion,cropMode:crop,long:!!opt('long'),dist:createHash('sha256').update(swSource).digest('hex').slice(0,16)}
let next=0,count=0
async function worker(){
 const page=await context.newPage()
 page.on('dialog',d=>d.dismiss())
 while(next<queue.length){
  const m=queue[next++]
  let row
  try{row={...await analyse(page,m),...meta}}
  catch(e){row={clip:m.clip,file:m.file,harnessError:e.message.split('\n')[0],...meta}}
  appendFileSync(out,JSON.stringify(row)+'\n')
  count++
  console.log(`${count}/${queue.length} ${m.clip} ${row.harnessError?'ERROR '+row.harnessError:(row.ef==null?'no EF':row.ef.toFixed(1)+'%')+' '+(row.pageGrade||'')}`)
 }
 await page.close()
}
await Promise.all(Array.from({length:jobs},worker))
await context.close();server.close()
