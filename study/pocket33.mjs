// Offline research adapter. The V2 worker remains the sole tracing engine.
// Supply the unmodified V2 recorded result and the frozen core.json artifact.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
function median(xs) {
  const s = [...xs].sort((a,b)=>a-b)
  return (s[(s.length-1)>>1]+s[s.length>>1])/2
}
export function fromRecorded(r, glare=false) {
  if (!r || /blank or frozen/i.test(r.reason || '') || !Array.isArray(r.beats) ||
      !Number.isFinite(r.ef) || r.ef<0 || r.ef>100) return {status:'unavailable'}
  return {status:'ok', raw:r.ef, finder:r.efBeatFinder, lo:r.q05, hi:r.q95, glare,
    grade:glare?'red':r.grade, passed:r.passed, beats:r.beats,
    trace:r.beats.map(b=>({edVol:r.volume?.[b.ed], esVol:r.volume?.[b.es], fallback:!!b.fallback}))}
}
export function classify(d, m, extra=null) {
  const missing = category=>({category,ef:null,score:null})
  if (!d || d.status!=='ok') return missing('unavailable')
  const {raw,finder,lo,hi,beats,trace,passed}=d
  if (![raw,finder,lo,hi,passed].every(Number.isFinite) || raw<0 || raw>100 || hi<lo ||
      !Array.isArray(beats) || !beats.length || !Array.isArray(trace) ||
      trace.length!==beats.length || !Number.isInteger(passed) || passed<0 || passed>beats.length)
    return missing('review')
  const e=beats.map(b=>b?.ef).filter(Number.isFinite)
  const v=trace.filter(b=>Number.isFinite(b?.edVol)&&Number.isFinite(b?.esVol)&&b.edVol>0&&b.esVol>=0)
      .map(b=>100*(1-b.esVol/b.edVol))
  if (!e.length || !v.length) return missing('review')
  const center=x=>clamp((50-x)/10,-4,4)
  const z=[1,center(raw),center(finder),center(median(v)),Math.min((hi-lo)/10,5),
    Math.min((Math.max(...e)-Math.min(...e))/10,5),1-passed/beats.length]
  if (extra) {
    if (!extra.every(Number.isFinite) || extra.length!==2 || extra[0]<0 || extra[0]>1 ||
        extra[1]<0 || extra[1]>100) return missing('review')
    const p=clamp(extra[0],1e-6,1-1e-6)
    z.push(Math.log(p/(1-p))/3,center(extra[1]))
  }
  if (m?.inputs?.length!==z.length-1 || ![m.low,m.high].every(Number.isFinite) ||
      m.low<0 || m.high>1 || m.high<m.low ||
      ![m.logistic,m.correction].every(b=>b?.length===z.length && b.every(Number.isFinite)))
    return missing('review')
  const dot=b=>b.reduce((sum,x,i)=>sum+x*z[i],0)
  const score=1/(1+Math.exp(-clamp(dot(m.logistic),-40,40)))
  const limited=!['green','yellow'].includes(d.grade)||d.glare||!passed||trace.some(b=>!b || b.fallback)
  const category=limited?'review':score>=m.high?'higher':score<m.low?'lower':'review'
  const ef=category==='review'?null:clamp(raw+clamp(dot(m.correction),-8,8),0,100)
  return {category,ef,score}
}
