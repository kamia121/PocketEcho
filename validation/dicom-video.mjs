// Convert JPEG-baseline multi-frame echo DICOMs to video files at their native frame rate.
// Usage: node validation/dicom-video.mjs <dicom dir or file> <out dir> [--codec h264|vp9] [--sums SHA256SUMS.txt]
// With --sums, a file is converted only once its SHA-256 matches, so a partial download is left for a later run.
// Writes <out>/<name>.mp4 (or .webm) and appends one JSON line per clip to <out>/manifest.jsonl.
// Only explicit VR little endian with encapsulated JPEG pixel data is supported.
import {readFileSync,readdirSync,statSync,mkdirSync,appendFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {basename,join} from 'node:path'
import {createHash} from 'node:crypto'

const LONG=new Set(['OB','OW','OF','OD','OL','SQ','UT','UN','UC','UR'])
// Tags kept for the manifest. Values inside sequences are read for ultrasound regions only.
const TAGS={'00020010':'transferSyntax','00280004':'photometric','00280008':'frames','00280010':'rows','00280011':'columns','00181063':'frameTimeMs','00180040':'cineRate','00080070':'manufacturer','00081090':'model'}
const REGION={'00186018':'minX','0018601a':'minY','0018601c':'maxX','0018601e':'maxY','00186024':'unitsX','00186026':'unitsY','0018602c':'deltaX','0018602e':'deltaY','00186012':'spatialFormat','00186014':'dataType'}

export function parse(buf){
 if(buf.toString('ascii',128,132)!=='DICM')throw Error('Not a DICOM Part 10 file')
 const out={regions:[]}
 let fragments=null
 function value(vr,o,len){
  if(vr==='US')return buf.readUInt16LE(o)
  if(vr==='UL')return buf.readUInt32LE(o)
  if(vr==='SS')return buf.readInt16LE(o)
  if(vr==='SL')return buf.readInt32LE(o)
  if(vr==='FD')return buf.readDoubleLE(o)
  if(vr==='FL')return buf.readFloatLE(o)
  return buf.toString('latin1',o,o+len).replace(/\0/g,'').trim()
 }
 // Returns the offset after the element list. stop is an end offset or a delimiter tag.
 function elements(o,end,sink,region){
  while(o<end){
   const group=buf.readUInt16LE(o),elem=buf.readUInt16LE(o+2)
   const tag=group.toString(16).padStart(4,'0')+elem.toString(16).padStart(4,'0')
   if(group===0xfffe){
    const len=buf.readUInt32LE(o+4)
    if(elem===0xe00d||elem===0xe0dd)return o+8
    throw Error('Unexpected item at '+o)
   }
   const vr=buf.toString('ascii',o+4,o+6)
   let len,head
   if(LONG.has(vr)){len=buf.readUInt32LE(o+8);head=12}else{len=buf.readUInt16LE(o+6);head=8}
   const start=o+head
   if(tag==='7fe00010'&&len===0xffffffff){
    fragments=[];let p=start
    for(;;){
     const g=buf.readUInt16LE(p),e=buf.readUInt16LE(p+2),l=buf.readUInt32LE(p+4)
     if(g!==0xfffe)throw Error('Bad pixel item')
     if(e===0xe0dd)return p+8
     fragments.push([p+8,p+8+l]);p+=8+l
    }
   }
   if(vr==='SQ'){
    let p=start
    const stop=len===0xffffffff?Infinity:start+len
    while(p<stop){
     const g=buf.readUInt16LE(p),e=buf.readUInt16LE(p+2),l=buf.readUInt32LE(p+4)
     if(g!==0xfffe)throw Error('Bad sequence item')
     if(e===0xe0dd){p+=8;break}
     const item={}
     p=l===0xffffffff?elements(p+8,Infinity,item,tag==='00186011'):(elements(p+8,p+8+l,item,tag==='00186011'),p+8+l)
     if(tag==='00186011')out.regions.push(item)
    }
    o=p;continue
   }
   const map=region?REGION:TAGS
   if(map[tag])sink[map[tag]]=value(vr,start,len)
   o=start+len
  }
  return o
 }
 elements(132,buf.length,out,false)
 if(!fragments)throw Error('No encapsulated pixel data')
 return {meta:out,fragments}
}

function frames(buf,fragments,count){
 // The first item is the basic offset table. Join the rest and split at JPEG start markers.
 const data=Buffer.concat(fragments.slice(1).map(([a,b])=>buf.subarray(a,b)))
 const soi=[]
 for(let i=0;i<data.length-3;i++)if(data[i]===0xff&&data[i+1]===0xd8&&data[i+2]===0xff&&(i===0||(data[i-2]===0xff&&data[i-1]===0xd9)||(data[i-3]===0xff&&data[i-2]===0xd9&&data[i-1]===0)))soi.push(i)
 if(count&&soi.length!==count)throw Error('Found '+soi.length+' JPEG frames, header says '+count)
 return data
}

export function convert(file,outDir,codec='h264'){
 const buf=readFileSync(file),{meta,fragments}=parse(buf)
 if(meta.transferSyntax!=='1.2.840.10008.1.2.4.50')throw Error('Unsupported transfer syntax '+meta.transferSyntax)
 const count=Number(meta.frames)||0,jpeg=frames(buf,fragments,count)
 const fps=meta.frameTimeMs?1000/Number(meta.frameTimeMs):Number(meta.cineRate)||30
 const name=basename(file).replace(/\.dcm$/i,''),ext=codec==='vp9'?'webm':'mp4'
 const target=join(outDir,name+'.'+ext)
 const enc=codec==='vp9'?['-c:v','libvpx-vp9','-crf','12','-b:v','0','-row-mt','1','-deadline','good','-cpu-used','4']:['-c:v','libx264','-preset','slow','-crf','12','-profile:v','high','-movflags','+faststart']
 // DICOM YBR_FULL_422 JPEG decodes as full-range YCbCr; output BT.601 limited range so browsers show the same gray levels.
 execFileSync('ffmpeg',['-y','-loglevel','error','-f','mjpeg','-framerate',fps.toFixed(6),'-i','pipe:0','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-colorspace','bt470bg','-color_primaries','bt470bg','-color_trc','smpte170m','-color_range','tv',...enc,target],{input:jpeg,maxBuffer:1<<30})
 const region=meta.regions.find(r=>r.spatialFormat===1&&r.unitsX===3)||null
 return {clip:name,file:basename(target),frames:count,fps,durationS:count/fps,rows:meta.rows,columns:meta.columns,manufacturer:meta.manufacturer,model:meta.model,cmPerPixelX:region?.deltaX??null,cmPerPixelY:region?.deltaY??null,sector:region&&{x0:region.minX,y0:region.minY,x1:region.maxX,y1:region.maxY}}
}

if(import.meta.url==='file://'+process.argv[1]){
 const [src,outDir]=process.argv.slice(2),codec=process.argv.includes('--codec')?process.argv[process.argv.indexOf('--codec')+1]:'h264'
 if(!src||!outDir){console.error('Usage: node validation/dicom-video.mjs <dicom dir or file> <out dir> [--codec h264|vp9]');process.exit(2)}
 mkdirSync(outDir,{recursive:true})
 const list=statSync(src).isDirectory()?readdirSync(src).filter(f=>/\.dcm$/i.test(f)).sort().map(f=>join(src,f)):[src]
 const sumsFile=process.argv.includes('--sums')?process.argv[process.argv.indexOf('--sums')+1]:null
 const sums=new Map(sumsFile?readFileSync(sumsFile,'utf8').split('\n').filter(Boolean).map(l=>l.trim().split(/\s+/)).map(([h,p])=>[basename(p),h]):[])
 const manifest=join(outDir,'manifest.jsonl'),done=new Set()
 // Only successful rows count as done. Failed clips are retried on the next run; the reader keeps the last row per clip.
 if(existsSync(manifest))for(const line of readFileSync(manifest,'utf8').split('\n'))if(line){const r=JSON.parse(line);if(r.error)done.delete(r.clip);else done.add(r.clip)}
 let n=0,waiting=0
 for(const file of list){
  const clip=basename(file).replace(/\.dcm$/i,'')
  if(done.has(clip))continue
  if(sumsFile&&sums.get(basename(file))!==createHash('sha256').update(readFileSync(file)).digest('hex')){waiting++;continue}
  try{appendFileSync(manifest,JSON.stringify(convert(file,outDir,codec))+'\n')}
  catch(e){appendFileSync(manifest,JSON.stringify({clip,error:e.message})+'\n')}
  if(++n%25===0)console.log(n+' converted')
 }
 console.log('Done. '+n+' new clips in '+outDir+(sumsFile?' · '+waiting+' not yet matching SHA256SUMS':''))
}
