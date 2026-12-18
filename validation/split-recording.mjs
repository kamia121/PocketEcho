// Split one phone recording of playback.mjs back into one clip per slate.
// Slates are runs of bright frames. Each clip starts at the slate's end plus the slate-to-first-frame
// delay to media time zero logged by the playback page, and lasts the clip's DICOM duration.
//
// Usage: node validation/split-recording.mjs --recording phone.mov --log playback-log.json --out <dir>
// Writes <dir>/<clip>.mp4, <dir>/manifest.jsonl for run-app.mjs, and <dir>/split-report.json.
import {spawnSync,execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'

const args=process.argv.slice(2),opt=k=>{const i=args.indexOf('--'+k);return i<0?null:args[i+1]}
const rec=opt('recording'),logFile=opt('log'),out=opt('out')
if(!rec||!logFile||!out){console.error('Usage: node validation/split-recording.mjs --recording <video> --log <playback-log.json> --out <dir>');process.exit(2)}
const log=JSON.parse(readFileSync(logFile,'utf8'))
mkdirSync(out,{recursive:true})

// Mean luma of a 32 x 18 thumbnail per frame, with presentation times from showinfo on stderr.
const N=32*18
const run=spawnSync('ffmpeg',['-hide_banner','-i',rec,'-an','-vf','scale=32:18,format=gray,showinfo','-fps_mode','passthrough','-f','rawvideo','pipe:1'],{maxBuffer:2**31})
if(run.status!==0)throw Error(run.stderr.toString().slice(-800))
const times=[...run.stderr.toString().matchAll(/pts_time:\s*([\d.]+)/g)].map(m=>Number(m[1]))
const raw=run.stdout,count=Math.min(times.length,Math.floor(raw.length/N))
const luma=Array.from({length:count},(_,i)=>{let s=0;for(let j=i*N;j<(i+1)*N;j++)s+=raw[j];return s/N})

// Threshold halfway between the dark and bright modes, so exposure and monitor brightness do not matter.
const sorted=luma.slice().sort((a,b)=>a-b),dark=sorted[Math.floor(.2*count)],bright=sorted[Math.floor(.995*count)]
const cut=(dark+bright)/2
const slates=[]
for(let i=0;i<count;i++){
 if(luma[i]<cut)continue
 let j=i;while(j+1<count&&luma[j+1]>=cut)j++
 const length=times[j]-times[i]
 if(length>.9&&length<2.5)slates.push({on:times[i],off:j+1<count?times[j+1]:times[j]})
 i=j
}
const report={recording:rec,frames:count,threshold:cut,slatesFound:slates.length,clipsLogged:log.clips.length,clips:[]}
if(slates.length!==log.clips.length){
 writeFileSync(join(out,'split-report.json'),JSON.stringify({...report,slates},null,1))
 throw Error(`Found ${slates.length} slates for ${log.clips.length} logged clips. See split-report.json.`)
}
// Check the phone clock against the playback clock using slate onsets.
const drift=slates.map((s,i)=>(s.on-slates[0].on)-(log.clips[i].slateOn-log.clips[0].slateOn)/1000)
report.maxSlateTimingErrorS=Math.max(...drift.map(Math.abs))
const manifest=[]
slates.forEach((s,i)=>{
 const c=log.clips[i],start=s.off+(c.clipZero-c.slateOff)/1000
 const file=c.clip+'.mp4'
 execFileSync('ffmpeg',['-y','-loglevel','error','-ss',start.toFixed(3),'-i',rec,'-t',c.duration.toFixed(3),'-an','-c:v','libx264','-crf','12','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart',join(out,file)])
 manifest.push({clip:c.clip,file,durationS:c.duration,recordingStartS:start})
 report.clips.push({n:c.n,clip:c.clip,slateOnS:s.on,clipStartS:start,timingErrorS:drift[i]})
})
writeFileSync(join(out,'manifest.jsonl'),manifest.map(m=>JSON.stringify(m)).join('\n')+'\n')
writeFileSync(join(out,'split-report.json'),JSON.stringify(report,null,1))
console.log(`Split ${manifest.length} clips. Largest slate timing error ${(1000*report.maxSlateTimingErrorS).toFixed(0)} ms.`)
