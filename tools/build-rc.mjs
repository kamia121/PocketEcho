import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const hash=data=>createHash('sha256').update(data).digest('hex')
const text=file=>read(file,'utf8')
function replace(source,from,to){
  if(source.split(from).length!==2)throw Error('Review RC integration at '+from)
  return source.replace(from,()=>to)
}

export function buildCandidate(base,sw){
  const dir='dist/rc/',entries=[]
  mkdirSync(dir)
  const put=(name,data)=>{
    write(dir+name,data)
    entries.push({name,url:name,size:Buffer.byteLength(data),sum:hash(data)})
  }
  for(const entry of base){
    if(entry.url!==entry.name){entries.push(entry);continue}
    const name=entry.name
    if(!['index.html','manifest.webmanifest','app.js','chambers.js'].includes(name))put(name,read('dist/'+name))
  }
  const manifest=JSON.parse(text('dist/manifest.webmanifest'))
  put('manifest.webmanifest',JSON.stringify({...manifest,name:'PocketEcho · Teaching preview',short_name:'Echo RC',scope:'./',id:'./'}))
  // Homepage shortcuts are relative to the site root, not the candidate.
  let html=text('dist/index.html').replace(/<nav id=launchers [^>]*>[\s\S]*?<\/nav>\n/,'')
  for(const [from,to] of [
    ['PocketEcho | Cine review','PocketEcho | Teaching preview'],
    ['<header>','<link rel="stylesheet" href="./rc.css"><header>'],
    ['<span class=tag>RESEARCH &nbsp; 0.17.1</span>','<span class=tag>RC 1 · Training</span><button id=feedback>Feedback</button>'],
    ['Start a new study','Review a cine loop'],
    ['Include the entire heart and the depth ruler. Avoid reflections.','Film a teaching display or open a video. Keep the full ultrasound sector in view.'],
    ['<div id=views>','<div id=rcSources hidden></div><div id=views>'],
    ['Open clip<input','Open cine<input'],
    ['<p><b>EF</b><br>Open Range.', '<p><b>EF</b><br>Open Choose interval.'],
    ['Analyze EF','Trace LV'],
    ['<button class=primary id=analyze>Trace LV</button>','<div id=rcRun><button class=primary id=analyze>Trace LV</button><button id=phasesOpen hidden disabled>Compare phases</button></div><small id=rcQuality></small>'],
    ['<summary>Range <span','<summary>Choose interval <span'],
    ['By default, quick scan uses the last 2 seconds for ventricles and 1.8 seconds for atria. Long scan uses the first 4 seconds for LV, 3 for atria and 2 for RV.','LV starts with the first four seconds or the available shorter loop. Move the selection to choose a different interval. Find steady range suggests a segment from motion and framing cues. Inspect it before tracing. RV uses up to two seconds and atria up to three.'],
    ['<div id=efContent>','<div id=efContent inert>'],
    ['<section id=lab>','<section id=lab><div id=rcNotice>Teaching only · No patient data or clinical use</div>'],
    ['<script src="./app.js"></script>',text('rc/panels.html')+'<script src="./app.js"></script><script type="module" src="./rc.mjs"></script>']
  ])html=replace(html,from,to)
  put('index.html',html)
  // Explicit extension points fail the build if the viewer changes underneath us.
  let app=text('dist/app.js')
  app=replace(app,'function resetAI(){','function resetAI(){window.rcReview?.clear();')
  app=replace(app,'const beat=r.beats[i]\n    track.review','const beat=r.beats[i]\n    window.rcReview?.begin(r,beat,glare,buf)\n    track.review')
  app=replace(app,'g.scale(canvas.width/w,canvas.height/h);g.drawImage(v,0,0,w,h)',
    'window.rcReview?.frame(id,v,canvas,pt)\n g.scale(canvas.width/w,canvas.height/h);g.drawImage(v,0,0,w,h)')
  app=replace(app,'const recordingSeconds=10','let recordingSeconds=12')
  app=replace(app,'long=longScans.has(kind)',"long=kind==='lv'||longScans.has(kind)")
  app=replace(app,'const next=rangeSamples&&steadyRange', "if(kind==='lv')continue\n  const next=rangeSamples&&steadyRange")
  app=replace(app,"$('scanChoice').hidden=!clip", "$('scanChoice').hidden=lv||!clip")
  app=replace(app,"'Selected by camera quality. Check the loop. Drag to adjust or reset for the original preset.'","'Steadiness suggestion only. Check both walls and the apex. Drag to adjust.'")
  // Wait for our own registration even when the main app previously claimed the URL.
  app=replace(app,"sw.ready.then(r=>r.active.postMessage('status',[channel.port2]))",
    "if(reg.active)reg.active.postMessage('status',[channel.port2]);else w?.addEventListener('statechange',()=>{if(w.state==='activated')w.postMessage('status',[channel.port2])})")
  put('app.js',app)
  let chambers=text('dist/chambers.js')
  // The candidate only displays an estimate once both source phases pass review checks.
  chambers=replace(chambers,"'EF '+pair.median.toFixed(1)+'%'","window.rcReview?.estimate(pair)||'Check trace'")
  chambers=replace(chambers,"new URL(e.name+'?hash='","new URL('../'+e.name+'?hash='")
  put('chambers.js',chambers)
  for(const file of ['rc.css','rc.mjs','feedback.mjs','capture.mjs'])put(file,read('rc/'+file))
  put('widths.mjs',read('study/motion.mjs'))
  const id=hash(sw+JSON.stringify(entries)).slice(0,16)
  write(dir+'sw.js','const id='+JSON.stringify(id)+', entries='+JSON.stringify(entries)+';\n'+sw)
  console.log('Teaching candidate',id)
}
