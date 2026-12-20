// V4.0 research-only estimator. Load results/model.json locally.
// Use recorded() for app integration. featureVector() and estimate() are for offline audits.
const clip=(x,a,b)=>Math.max(a,Math.min(b,x))
function q(values,p){
 const s=values.slice().sort((a,b)=>a-b),u=p*(s.length-1),i=Math.floor(u)
 return s[i]+(u-i)*(s[Math.min(i+1,s.length-1)]-s[i])
}
const med=values=>q(values,.5)
const spread=values=>Math.max(...values)-Math.min(...values)
const avg=values=>values.reduce((a,b)=>a+b,0)/values.length
const rms=values=>Math.sqrt(avg(values.map(x=>x*x)))
function dot(x,w){return x.reduce((s,v,i)=>s+v*w[i+1],w[0])}
export function curvesFromPoints(points,T){
 if(!Number.isInteger(T)||T<50||T>200||points?.length!==T*84)throw Error('No V2 frame trace')
 return Array.from({length:T},(_,i)=>{
   const off=i*84
   const d=(a,b)=>Math.hypot(points[off+2*a]-points[off+2*b],points[off+2*a+1]-points[off+2*b+1])
   return [...Array.from({length:20},(_,j)=>d(j+1,40-j)),d(0,41)]
 })
}
export function featureVector(d,c){
 if(d?.status!=='ok'||!Array.isArray(c)||!d.beats?.length||c.length<50||c.length>200||
    c.some(a=>a.length!==21||a.some(z=>z<0||!Number.isFinite(z))||a[20]<=0))throw Error('Invalid loop')
 const v=c.map(a=>a[20]*a.slice(0,20).reduce((s,x)=>s+x*x,0))
 if(Math.min(...v)<=0)throw Error('Empty volume')
 const cycles=[],pairs=[]
 const at=t=>v[Math.floor(t)]*(1-t+Math.floor(t))+v[Math.min(c.length-1,Math.floor(t)+1)]*(t-Math.floor(t))
 for(const [j,b] of d.beats.entries()){
   const a=b.ed,z=b.es
   if(!Number.isInteger(a)||!Number.isInteger(z)||!c[a]||!c[z])throw Error('Frame out of bounds')
   const change=(i,k)=>1-rms(c[z].slice(i,k))/Math.max(.1,rms(c[a].slice(i,k)))
   pairs.push([1-v[z]/v[a],1-c[z][20]/c[a][20],change(0,7),change(7,14),change(14,20),
     rms(c[a].slice(0,20))/c[a][20],rms(c[z].slice(0,20))/c[z][20]])
   if(j+1>=d.beats.length||d.trace[j].fallback||d.trace[j+1].fallback)continue
   const end=d.beats[j+1].ed
   if(z-a<2||end-z<2)continue
   cycles.push([at(a+(z-a)/3),at(a+2*(z-a)/3),at(z+(end-z)/3),at(z+2*(end-z)/3)].map(n=>n/v[a]))
 }
 const vec=pairs[0].map((_,j)=>med(pairs.map(a=>a[j])))
 const sm=v.map((z,i)=>(v[Math.max(0,i-1)]+2*z+v[Math.min(v.length-1,i+1)])/4)
 const v90=q(sm,.9),norm=sm.map(x=>x/v90),bot=q(norm,.1)
 const len=c.map(a=>a[20]),rates=norm.slice(1).map((x,i)=>x-norm[i])
 const wave=cycles.length?cycles[0].map((_,j)=>med(cycles.map(a=>a[j]))):[1,2,2,1].map(z=>1-vec[0]*z/3)
 const variation=cycles.length?avg(cycles[0].map((_,j)=>spread(cycles.map(a=>a[j])))):0
 const x=[d.raw,d.finder,...vec,spread(d.beats.map(b=>b.ef)),d.hi-d.lo,1-d.passed/d.beats.length,
   1-bot,1-q(len,.1)/q(len,.9),med(norm)-(bot+1)/2,-q(rates,.1)*50,q(rates,.9)*50,
   ...wave,variation,cycles.length?0:1]
 if(!x.every(Number.isFinite))throw Error('Incomplete features')
 return x
}
export function estimate(x,bundle){
 const p=bundle.full
 if(bundle.version!=='4.0'||x.length!==p.mean.length)throw Error('Unexpected feature count')
 const z=x.map((v,i)=>clip((v-p.mean[i])/p.sd[i],-4,4))
 const weight=1/(1+Math.exp(-clip(dot(z,p.gate),-35,35)))
 const low=clip(dot(z,p.low),0,40-1e-6),higher=clip(dot(z,p.higher),40,100)
 const result={weight,low,higher,soft:weight*low+(1-weight)*higher,hard:weight>=.5?low:higher,
   pooled:clip(dot(z,p.pooled),0,100),hard90:weight>=bundle.cutoff?low:higher}
 if(!Object.values(result).every(Number.isFinite))throw Error('Invalid prediction')
 return result
}
export function recorded(r,glare,bundle){
 const unavailable={researchOnly:true,experimentalEF:null}
 if(!r||glare!==false||!['green','yellow'].includes(r.grade)||!Number.isFinite(r.ef)||r.ef<=0||r.ef>=100||
    !r.beats?.length||r.beats.some(b=>b.flag||b.fallback||b.es<=b.ed)||r.passed!==r.beats.length||
    /blank|frozen/i.test(r.reason||''))return unavailable
 try{
   const d={status:'ok',raw:r.ef,beats:r.beats,trace:r.beats,finder:r.efBeatFinder,
     lo:r.q05,hi:r.q95,passed:r.passed}
   const x=featureVector(d,curvesFromPoints(r.points,r.T))
   return {researchOnly:true,experimentalEF:estimate(x,bundle).soft}
 }catch{return unavailable}
}
