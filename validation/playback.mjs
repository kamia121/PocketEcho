// Camera arm: play selected clips full screen, each after a white ID slate, so one continuous
// phone recording of the monitor can be split back into clips with split-recording.mjs.
//
// Usage: node validation/playback.mjs --clips <converted clip dir> --list <ids.txt> [--port 8130]
// Open the printed address in Chrome on the monitor you will film, press F for full screen, then Start.
// When the run ends, the page downloads playback-log.json. Keep it with the recording.
import {createServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {join,basename} from 'node:path'

const args=process.argv.slice(2),opt=k=>{const i=args.indexOf('--'+k);return i<0?null:args[i+1]}
const dir=opt('clips'),list=opt('list'),port=Number(opt('port')||8130)
if(!dir||!list){console.error('Usage: node validation/playback.mjs --clips <dir> --list <ids.txt>');process.exit(2)}
const manifest=new Map(readFileSync(join(dir,'manifest.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).map(m=>[m.clip,m]))
const ids=readFileSync(list,'utf8').split(/\s+/).filter(Boolean)
if(new Set(ids).size!==ids.length){console.error('Clip IDs in the list must be unique');process.exit(1)}
const missing=ids.filter(id=>!manifest.get(id)?.file)
if(missing.length){console.error('Not in manifest: '+missing.join(', '));process.exit(1)}
const items=ids.map((id,i)=>({n:i+1,clip:id,file:manifest.get(id).file,duration:manifest.get(id).durationS}))

const page=`<!doctype html><meta charset=utf-8><title>PocketEcho playback</title>
<style>html,body{margin:0;height:100%;background:#000;color:#000;font:600 14vh system-ui;overflow:hidden;cursor:none}
#slate{position:fixed;inset:0;background:#fff;display:none;align-items:center;justify-content:center;flex-direction:column}
#slate small{font-size:5vh;font-weight:400}video{position:fixed;inset:0;margin:auto;max-width:100%;max-height:100%;display:none}
#intro{color:#ccc;font:400 3vh system-ui;padding:4vh;cursor:auto}button{font:inherit;padding:1vh 3vh}</style>
<div id=intro><p>${items.length} clips, about ${Math.ceil(items.reduce((s,x)=>s+x.duration+3.5,5)/60)} minutes. Press F for full screen, start the phone recording, then press Start.</p>
<p>Each clip: 1 s black, 1.5 s white slate, 1 s black, the clip once at native size, 0.5 s black.</p><button id=go>Start</button></div>
<div id=slate><span id=num></span><small id=cid></small></div><video id=v muted playsinline preload=auto></video>
<script>
const items=${JSON.stringify(items)},log={start:null,screen:[screen.width,screen.height,devicePixelRatio],clips:[]}
const wait=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>performance.now()-log.start
const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
document.onkeydown=e=>{if(e.key==='f')document.documentElement.requestFullscreen()}
go.onclick=async()=>{
 intro.remove();log.start=performance.now();await wait(5000)
 for(const it of items){
  await wait(1000)
  num.textContent=it.n;cid.textContent=it.clip;slate.style.display='flex';await frame();const s0=now()
  await wait(1500);slate.style.display='none';await frame();const s1=now()
  v.src='clips/'+encodeURIComponent(it.file);await new Promise(r=>v.oncanplaythrough=r)
  await wait(Math.max(0,1000-(now()-s1)))
  v.style.display='block'
  // Media time zero on the page clock: first presented frame minus its media time.
  const shown=new Promise(r=>v.requestVideoFrameCallback((t,m)=>r({t:m.expectedDisplayTime-log.start,mediaTime:m.mediaTime})))
  const ended=new Promise(r=>v.onended=r)
  await v.play();const first=await shown;await ended;const c1=now()
  v.style.display='none';await frame()
  log.clips.push({n:it.n,clip:it.clip,slateOn:s0,slateOff:s1,clipZero:first.t-1000*first.mediaTime,firstMediaTime:first.mediaTime,clipEnd:c1,duration:it.duration})
  await wait(500)
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(log,null,1)],{type:'application/json'}));a.download='playback-log.json';a.click()
 document.body.style.color='#888';document.body.append('Done')
}
</script>`
createServer((req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://x').pathname)
 if(path==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(page)}
 const file=path.startsWith('/clips/')&&join(dir,basename(path))
 if(!file||!existsSync(file)){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':file.endsWith('.webm')?'video/webm':'video/mp4'});res.end(readFileSync(file))
}).listen(port,'127.0.0.1',()=>console.log(`${items.length} clips. Open http://127.0.0.1:${port}/ in Chrome on the monitor you will film.`))
