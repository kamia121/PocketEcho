import {fromRecorded,classify} from './pocket33.mjs'
import {featureVector,estimate,curvesFromPoints} from './pocket40.mjs'
export function scores(d,curves,model,build){
  const gate=classify(d,model.screen)
  if(!Number.isFinite(gate.score))throw Error('Invalid gate')
  const primary={v2:d.raw,score:gate.score,flag:gate.score>=model.screen.low,reportable:gate.ef!==null}
  try{
    if(build.gate[0]!==model.screen.low||build.gate[1]!==model.screen.high)throw Error('gate')
    const spec=estimate(featureVector(d,curves),model.specialists)
    const {down,up}=build.rule,[lo,hi,confirm]=build.gate
    const adjust=gate.score>=hi&&spec.low<d.raw?-down*Math.min(8,d.raw-spec.low):
      gate.score<lo&&spec.weight<confirm&&d.raw>=40&&spec.higher>d.raw?up*Math.min(8,spec.higher-d.raw):0
    const v41=d.raw+.5*Math.max(-8,Math.min(8,gate.score>=hi?spec.low-d.raw:gate.score<lo?spec.higher-d.raw:0))
    if(!Number.isFinite(adjust)||!Number.isFinite(v41))throw Error('experimental')
    return {...primary,v41,v42:d.raw+adjust,experimental:'available'}
  }catch{return {...primary,v41:null,v42:null,experimental:'unavailable'}}
}
export function summarize(r,glare,model,build){
 if(!r)return {status:'inference_failed'}
 if(/blank or frozen/i.test(r.reason||''))return {status:'uninterpretable'}
 if(!Number.isFinite(r.ef)||r.ef<=0||r.ef>=100||!Number.isInteger(r.T)||r.T<50||r.T>200||
    r.points?.length!==r.T*84||!r.beats?.length||r.volume?.length!==r.T||!['green','yellow','red'].includes(r.grade))return {status:'invalid_measurement'}
 const d=fromRecorded(r,glare)
 if(d.status!=='ok'||!Number.isFinite(r.efBeatFinder)||!Number.isFinite(r.q05)||!Number.isFinite(r.q95)||
    !r.beats.every(b=>Number.isFinite(b.ef)&&Number.isInteger(b.ed)&&Number.isInteger(b.es)&&b.ed>=0&&b.es>=0&&b.ed<r.T&&b.es<r.T))return {status:'invalid_measurement'}
 const summary=scores(d,curvesFromPoints(r.points,r.T),model,build)
 const grade=glare?'red':r.grade
 return {status:'scored',grade,glare,beats:r.beats.length,passed:r.passed,...summary}
}
export function sample(frames,times,duration) {
 if(frames.length!==times.length||!Number.isFinite(duration)||!frames.length)return {status:'no_frames'}
 const t=Math.min(duration,4),n=Math.floor(t*50+1e-6)
 if(n<50)return {status:'too_short'}
 if(times.some((a,i)=>!Number.isFinite(a)||a<0||(i&&a<=times[i-1]))||times[0]>.12||
   times.some((a,i)=>i&&a-times[i-1]>.25)||t-times.at(-1)>.25||frames.length<Math.ceil(t*10))return {status:'sampling_gap'}
 const data=new Uint8Array(n*12544)
 let k=0,hot=0,glare=false,lo=255,hi=0,moved=false
 for(let i=0;i<n;i++){
   while(k+1<times.length&&times[k+1]<=i/50+1e-7)k++
   const f=frames[k]
   if(!(f.gray instanceof Uint8Array)||f.gray.length!==12544)return {status:'invalid_frame'}
   data.set(f.gray,i*12544)
   hot=f.hot?hot+1:0;glare ||= hot>=5
   for(let j=0;j<12544;j+=5){
     const x=f.gray[j]
     if(x<lo)lo=x
     if(x>hi)hi=x
     if(Math.abs(x-data[j])>5)moved=true
   }
 }
 if(!moved||hi-lo<=12)return {status:'blank_or_frozen'}
 return {status:'ok',data,glare,T:n}
}
