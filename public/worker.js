/* SimpsonEF inference pipeline (browser and Node). Mirrors src/pipeline.py (SimpsonEF.analyse):
 *   frames (T x 112 x 112, uint8 grey) -> FrameTracer on every frame -> chords -> BeatFinder -> ED / ES of every beat
 *   -> BeatTracer on each beat's ED and ES windows -> Simpson's rule per beat -> median over beats -> conformal 90% interval;
 * analyseBiplane mirrors SimpsonEF.analyse_biplane (4- and 2-chamber views, FrameTracer tracings, one disk height).
 * Points use the tracing convention of EchoNet-Dynamic: x = column + 1, y = 112 - row.
 * The browser demo skips the 15-copy input averaging of src/pipeline.py (on VAL it changes R2 by less than 0.001). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SimpsonEF = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const S = 112, NP = 42;

  function chords(P, off) {                    // P: Float32Array of 42 x 2 points starting at off -> 20 widths + axis length
    const out = new Float32Array(21);
    for (let i = 0; i < 20; i++) {
      const a = off + 2 * (1 + i), b = off + 2 * (40 - i);
      out[i] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1]);
    }
    out[20] = Math.hypot(P[off] - P[off + 82], P[off + 1] - P[off + 83]);
    return out;
  }

  function volume(c) {                          // method of disks, pixel units (pi / 4 / 20 cancels in EF)
    let s = 0;
    for (let i = 0; i < 20; i++) s += c[i] * c[i];
    return (Math.PI / 4) * s * c[20] / 20;
  }

  function windowStack(frames, T, t, offsets, dst, dstOff) {   // frames at t + offset, clipped to the clip, as channels in [0, 1]
    const n = S * S;
    for (let k = 0; k < offsets.length; k++) {
      const f = Math.min(T - 1, Math.max(0, t + offsets[k]));
      const src = f * n, d = dstOff + k * n;
      for (let j = 0; j < n; j++) dst[d + j] = frames[src + j] / 255;
    }
  }

  /* scipy.signal.find_peaks(x, prominence=p): local maxima (middle of plateaus) whose prominence is at least p. */
  function findPeaks(x, prom) {
    const n = x.length, peaks = [];
    let i = 1;
    while (i < n - 1) {
      if (x[i - 1] < x[i]) {
        let ahead = i + 1;
        while (ahead < n - 1 && x[ahead] === x[i]) ahead++;
        if (x[ahead] < x[i]) { peaks.push(Math.floor((i + ahead - 1) / 2)); i = ahead; }
      }
      i++;
    }
    return peaks.filter(function (p) {
      let lmin = x[p], j = p - 1;
      while (j >= 0 && x[j] <= x[p]) { if (x[j] < lmin) lmin = x[j]; j--; }
      let rmin = x[p]; j = p + 1;
      while (j < n && x[j] <= x[p]) { if (x[j] < rmin) rmin = x[j]; j++; }
      return x[p] - Math.max(lmin, rmin) >= prom;
    });
  }

  const sigmoid = function (v) { return 1 / (1 + Math.exp(-v)); };
  function median(a) { const b = a.slice().sort(function (p, q) { return p - q; }); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }

  async function run(session, Tensor, data, dims) {
    const feeds = {}; feeds[session.inputNames[0]] = new Tensor("float32", data, dims);
    return await session.run(feeds);
  }

  /* Steps 1-2 for one view. frames: Uint8Array of T * 112 * 112; models: {frametracer, beatfinder, beattracer} ORT sessions;
   * cfg: docs/models/config.json. Returns FrameTracer's points on every frame, the volume curve, BeatFinder's output and the beats. */
  async function traceAndFindBeats(frames, T, models, Tensor, cfg, progress) {
    const n = S * S, offA = cfg.frametracer_offsets, chunk = 4;
    // 1. FrameTracer on every frame
    const P = new Float32Array(T * NP * 2);
    for (let s = 0; s < T; s += chunk) {
      const m = Math.min(chunk, T - s), x = new Float32Array(m * offA.length * n);
      for (let b = 0; b < m; b++) windowStack(frames, T, s + b, offA, x, b * offA.length * n);
      const o = await run(models.frametracer, Tensor, x, [m, offA.length, S, S]);
      P.set(o.points.data, s * NP * 2);
      progress("frames", (s + m) / T,s+m,T);
    }
    const feats = new Float32Array(T * 21), vol = new Float32Array(T);
    for (let t = 0; t < T; t++) { const c = chords(P, t * NP * 2); feats.set(c, t * 21); vol[t] = volume(c); }
    // 2. BeatFinder on the whole clip; every ED peak with the first ES peak before the next ED peak
    const fo = await run(models.beatfinder, Tensor, feats, [1, T, 21]);
    const heat = fo.heat.data, q = Array.from(fo.ef.data).map(function (v) { return 100 * v; });
    const hed = [0], hes = [0];
    for (let t = 0; t < T; t++) { hed.push(sigmoid(heat[2 * t])); hes.push(sigmoid(heat[2 * t + 1])); }
    hed.push(0); hes.push(0);
    const ed = findPeaks(hed, cfg.peak_prominence).map(function (p) { return p - 1; });
    const es = findPeaks(hes, cfg.peak_prominence).map(function (p) { return p - 1; });
    // A boundary peak can be created by the zero padding used above.
    // Never replace a missing contraction with global volume extrema.
    const {beats, skipped}=completeCycles(ed,es,T)
    if(!beats.length)throw Error('No complete beat. Select a longer interval with filling, contraction and the next filling peak.')
    return { T: T, points: P, volume: Array.from(vol), beats: beats, skipped, edFrames: ed, esFrames: es,
             efBeatFinder: q[0], q05: Math.min(q[1], q[2]), q95: Math.max(q[1], q[2]) };
  }

  /* Single plane (EchoNet-Dynamic convention): steps 1-2, BeatTracer on each beat, Simpson per beat, median, conformal interval. */
  async function analyse(frames, T, models, Tensor, cfg, progress) {
    progress = progress || function () {};
    const r = await traceAndFindBeats(frames, T, models, Tensor, cfg, progress), n = S * S, offB = cfg.beattracer_offsets, cB = 2 * offB.length;
    progress("pairs", 0,0,r.beats.length);
    for (let k = 0; k < r.beats.length; k++) {
      const b = r.beats[k], x = new Float32Array(cB * n);
      windowStack(frames, T, b.ed, offB, x, 0); windowStack(frames, T, b.es, offB, x, offB.length * n);
      const p = (await run(models.beattracer, Tensor, x, [1, cB, S, S])).points.data;
      b.pointsED = Array.from(p.slice(0, NP * 2)); b.pointsES = Array.from(p.slice(NP * 2, 2 * NP * 2));
      b.ef = 100 * (1 - volume(chords(p, NP * 2)) / volume(chords(p, 0)));
      progress("pairs", (k + 1) / r.beats.length,k+1,r.beats.length);
    }
    r.ef = median(r.beats.map(function (b) { return b.ef; }));
    const sc = (r.q95 - r.q05) / 2 + Math.abs(r.ef - r.efBeatFinder), Q = cfg.conformal_Q90;
    r.lo = r.ef - Q * sc; r.hi = r.ef + Q * sc; r.mode = "single";
    return r;
  }

  /* Biplane (CAMUS convention): steps 1-2 on each view, FrameTracer's ED and ES tracings, one disk height for both phases:
   * EF = 1 - sum a_ES b_ES / sum a_ED b_ED. The i-th beat of one view is paired with the i-th of the other; median over pairs. */
  async function analyseBiplane(f4, T4, f2, T2, models, Tensor, cfg, progress) {
    progress = progress || function () {};
    const pick = function (r) {
      r.beats.forEach(function (b) {
        b.pointsED = Array.from(r.points.slice(b.ed * NP * 2, (b.ed + 1) * NP * 2)); b.pointsES = Array.from(r.points.slice(b.es * NP * 2, (b.es + 1) * NP * 2));
        b.ef = 100 * (1 - volume(chords(b.pointsES, 0)) / volume(chords(b.pointsED, 0)));
      });
      return r;
    };
    const a = pick(await traceAndFindBeats(f4, T4, models, Tensor, cfg, function (w, f) { progress(w + " (4-chamber)", f / 2); }));
    const b = pick(await traceAndFindBeats(f2, T2, models, Tensor, cfg, function (w, f) { progress(w + " (2-chamber)", 0.5 + f / 2); }));
    const efs = [];
    for (let i = 0; i < Math.min(a.beats.length, b.beats.length); i++) {
      const aE = chords(a.beats[i].pointsED, 0), aS = chords(a.beats[i].pointsES, 0), bE = chords(b.beats[i].pointsED, 0), bS = chords(b.beats[i].pointsES, 0);
      let num = 0, den = 0;
      for (let j = 0; j < 20; j++) { num += aS[j] * bS[j]; den += aE[j] * bE[j]; }
      efs.push(100 * (1 - num / den));
    }
    return { mode: "biplane", ef: median(efs), beatEF: efs, views: { "4CH": a, "2CH": b } };
  }

  return { analyse: analyse, analyseBiplane: analyseBiplane, findPeaks: findPeaks, chords: chords, volume: volume, S: S };
});

// Pair each observed filling peak with a contraction and the next observed
// filling peak. A complete cycle does not have to fill a four-second clip.
function completeCycles(ed,es,T){
 const beats=[]
 let skipped=0
 for(let i=0;i<ed.length;i++){
  const start=ed[i],next=ed[i+1]
  const ends=es.filter(j=>j>start&&j<(next??T))
  if(!ends.length)continue
  if(start<=0||!Number.isInteger(next)||next>=T-1||ends.length!==1||
     ends[0]-start<3||next-ends[0]<2){skipped++;continue}
  beats.push({ed:start,es:ends[0],nextEd:next})
 }
 return {beats,skipped}
}

const config={
 "frametracer_offsets": [
  -24,
  -20,
  -16,
  -12,
  -8,
  -4,
  0,
  4,
  8,
  12,
  16,
  20,
  24
 ],
 "beattracer_offsets": [
  -24,
  -20,
  -16,
  -12,
  -8,
  -4,
  0,
  4,
  8,
  12,
  16,
  20,
  24
 ],
 "fps": 50,
 "size": 112,
 "peak_prominence": 0.1,
 "conformal_Q90": 0.8543990912411858,
 "interval": "EF +- Q90 * ((q95 - q05) / 2 + |EF_formula - EF_beatfinder|), EF in points",
 "fallback": "no ED -> ES pair: frames of largest and smallest FrameTracer volume"
}
const modelNames=['frametracer','beatfinder','beattracer']
function square(w,h){
 const k=112/Math.max(w,h),dx=(112-w*k)/2,dy=(112-h*k)/2
 return {k,dx,dy,map:(p,i)=>[(p[i*2]-.5-dx)/k,(112.5-p[i*2+1]-dy)/k]}
}
// A finite BeatTracer coordinate can be a distant outlier. Keep only
// consecutive, paired levels from the apex. Never bridge a rejected level
// or invent an endpoint. This is a display limit, not a new volume contour.
function phaseDepth(p){
 if(p?.length!==84||!p.every(Number.isFinite))return 0
 const dx=p[82]-p[0],dy=p[83]-p[1],L=Math.hypot(dx,dy)
 if(L<5)return 0
 const axial=i=>((p[2*i]-p[0])*dx+(p[2*i+1]-p[1])*dy)/(L*L)
 let end=20
 for(let i=1;i<=20;i++){
  const j=41-i,prev=i===1?0:j+1
  if(axial(i)<axial(i-1)-.05||axial(j)<axial(prev)-.05||
     Math.abs(axial(i)-axial(j))>.15){end=i-1;break}
 }
 // Test both walls together. A fold can also involve a nonadjacent point.
 // If the defect reaches the middle of the chamber, omit the whole line.
 for(let depth=end;depth>=13;depth--)if(wallGeometry(p,depth))return depth
 return 0
}
// Compare BeatTracer to the coordinate-wise median of FrameTracer in +/-40 ms.
// Use the reference long axis so a stray apex cannot inflate the denominator.
function drift(points,index,p){
 if(!points||points.length<84)return false
 const start=Math.max(0,index-2),end=Math.min(points.length/84,index+3)
 const q=[]
 for(let k=0;k<84;k++){
  const xs=[]
  for(let t=start;t<end;t++)xs.push(points[t*84+k])
  if(!xs.length||!xs.every(Number.isFinite))return true
  xs.sort((a,b)=>a-b)
  q.push((xs[(xs.length-1)>>1]+xs[xs.length>>1])/2)
 }
 const L=Math.hypot(q[0]-q[82],q[1]-q[83])
 if(L<5)return true
 let outside=0
 for(let j=0;j<84;j+=2){
  const ratio=Math.hypot(p[j]-q[j],p[j+1]-q[j+1])/L
  if(ratio>.32)return true
  if(ratio>.18)outside++
 }
 return outside>=5
}
function middle(values){
 const a=values.slice().sort((x,y)=>x-y)
 return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null
}
function assess(r,frames){
 const reasons=new Set()
 for(const b of r.beats){
  const why=[]
  if(b.fallback)why.push('Fallback frames, no paired beat')
  if(b.es<=b.ed)why.push('Uncertain phase order')
  if(!Number.isFinite(b.ef)||b.ef<=0||b.ef>=100)why.push('EF outside expected bounds')
  if(b.balance<shadowLimit)why.push('One wall is not clear, possible shadow')
  if(b.spread>10)why.push('EF changes with small shifts of the picture')
  b.drawable=[b.ed,b.es].every(i=>Number.isInteger(i)&&i>=0&&i<frames)&&
   [b.pointsED,b.pointsES].every(a=>a?.length===84&&a.every(Number.isFinite))
  b.traceDepth={ED:0,ES:0}
  if(!b.drawable)why.push('Check contour geometry')
  if(b.drawable)for(const phase of ['ED','ES']){
   const depth=phaseDepth(b['points'+phase])
   b.traceDepth[phase]=depth
   if(depth<20)why.push(phase+(depth?' partial wall · unsafe base omitted':' wall omitted · check geometry'))
   if(drift(r.points,b[phase.toLowerCase()],b['points'+phase]))why.push(phase+' contour disagrees with nearby frames')
  }
  b.issues=why
  b.flag=!!why.length
  why.forEach(x=>reasons.add(x))
 }
 const e=r.beats.map(b=>b.ef).filter(Number.isFinite).sort((a,b)=>a-b)
 if(!e.length)throw Error('No finite Simpson EF returned. Try another clip.')
 const n=e.length,m=n>>1,span=e[n-1]-e[0]
 r.ef=n%2?e[m]:e[m-1]/2+e[m]/2
 const passing=r.beats.filter(b=>!b.flag)
 r.passed=passing.length
 const center=middle(passing.map(b=>b.ef))
 // A tracing that fails its own checks must not move the reported EF. Keep
 // r.ef as the raw median of every pair for the study and validation records.
 // With nothing passing, a beat short only of its basal end is still better
 // evidence than one traced through a shadow.
 r.kept=center??middle(r.beats.filter(b=>b.balance>=shadowLimit&&b.issues.every(x=>/partial wall/.test(x))).map(b=>b.ef))
 if(!passing.length)reasons.add(r.kept===null?'No beat passed the tracing checks · raw value only':'No beat passed every check · EF from beats with both walls clear but a partial base')
 else if(passing.length<r.beats.length)reasons.add((r.beats.length-passing.length)+' failed beat'+(r.beats.length-passing.length===1?'':'s')+' left out of the EF')
 r.screened=passing.length>=2&&passing.length>r.beats.length/2&&
  Math.max(...passing.map(b=>b.ef))-Math.min(...passing.map(b=>b.ef))<=10?center:null
 const available=r.beats.filter(b=>b.drawable&&Number.isFinite(b.ef))
 const intact=available.filter(b=>b.traceDepth.ED===20&&b.traceDepth.ES===20)
 const choices=passing.length?passing:intact.length?intact:available
 const target=center??r.ef
 const selected=choices.sort((a,b)=>Math.abs(a.ef-target)-Math.abs(b.ef-target))[0]
 r.first=selected?r.beats.indexOf(selected):0
 if(n===1)reasons.add('Only one estimate')
 if(span>10)reasons.add('Wide variation')
 r.grade=reasons.size?'red':n>=3&&span<=5?'green':'yellow'
 r.reason=[...reasons,n+' estimate'+(n===1?'':'s'),...(n>1?['Range '+e[0].toFixed(1)+' to '+e[n-1].toFixed(1)+'% ('+span.toFixed(1)+' points)']:[])].join(' · ')
 return r
}
// Retrace each beat with the picture nudged a few pixels each way. A border the
// model can really see stays put. Keep the median outline and record how far the
// five EFs differ, so a beat that depends on the exact crop can be left out.
const shadowLimit=.55
const nudges=[[0,0],[4,0],[-4,0],[0,4],[0,-4]]
// A shadow or haze brightens gradually and has no sharp inner border, but the
// tracer still draws one through it. Compare the steepest step along the apical
// and mid levels of the two walls. A low ratio means one wall is not really seen.
function wallBalance(p,image){
 const sides=[0,1].map(side=>{
  const steps=[]
  for(let k=1;k<=13;k++){
   const i=2*(side?41-k:k),o=82-i,dx=p[i]-p[o],dy=p[i+1]-p[o+1],n=Math.hypot(dx,dy)
   const at=r=>{
    const x=Math.round(p[i]-1+dx*r/n),y=Math.round(112-p[i+1]-dy*r/n)
    return x>=0&&x<112&&y>=0&&y<112?image[y*112+x]:NaN
   }
   let best=0
   for(let r=-3;r<=3;r++)best=Math.max(best,(at(r+1)+at(r+2)-at(r-1)-at(r-2))/2||0)
   steps.push(best)
  }
  return middle(steps)
 })
 return Math.max(...sides)>0?Math.min(...sides)/Math.max(...sides):0
}
async function steadyPairs(r,data,T,models,Tensor,api){
 const off=config.beattracer_offsets,n=12544,session=models.beattracer
 for(const b of r.beats){
  const sets=[]
  for(const [dx,dy] of nudges){
   const x=new Float32Array(2*off.length*n)
   ;[b.ed,b.es].forEach((mid,phase)=>off.forEach((o,j)=>{
    const from=Math.max(0,Math.min(T-1,mid+o))*n,to=(phase*off.length+j)*n
    for(let y=Math.max(0,dy);y<Math.min(112,112+dy);y++)for(let u=Math.max(0,dx);u<Math.min(112,112+dx);u++)
     x[to+y*112+u]=data[from+(y-dy)*112+u-dx]/255
   }))
   const p=(await session.run({[session.inputNames[0]]:new Tensor('float32',x,[1,2*off.length,112,112])})).points.data
   sets.push(Array.from(p,(v,i)=>i%2?v+dy:v-dx))
  }
  const ef=p=>100*(1-api.volume(api.chords(p,84))/api.volume(api.chords(p,0)))
  const efs=sets.map(ef),mid=sets[0].map((_,i)=>middle(sets.map(p=>p[i])))
  b.pointsED=mid.slice(0,84);b.pointsES=mid.slice(84)
  b.balance=Math.min(...[[b.ed,b.pointsED],[b.es,b.pointsES]].map(([t,p])=>wallBalance(p,data.subarray(t*n,(t+1)*n))))
  b.ef=ef(mid);b.spread=efs.every(Number.isFinite)?Math.max(...efs)-Math.min(...efs):Infinity
 }
}
async function infer(data,T,models,Tensor,progress,api,steady=false){
 if(T<50||T>200||data.length!==T*112*112)throw Error('Use a 1 to 4 second A4C segment.')
 const r=await api.analyse(data,T,models,Tensor,config,progress)
 if(steady)await steadyPairs(r,data,T,models,Tensor,api)
 return assess(r,T)
}
if(typeof module!=='undefined')module.exports={square,assess,infer,config}
// Map a rectified image back to four clockwise video coordinates.
function project(q){
 const [a,b,c,d]=q
 for(let i=0;i<4;i++){
  const p=q[i],r=q[(i+1)%4],s=q[(i+2)%4]
  if((r.x-p.x)*(s.y-p.y)-(r.y-p.y)*(s.x-p.x)<=0)throw Error('Select a convex rectangle clockwise from the top left.')
 }
 const u=b.x-c.x,v=d.x-c.x,m=b.y-c.y,n=d.y-c.y
 const x=a.x-b.x+c.x-d.x,y=a.y-b.y+c.y-d.y
 const den=u*n-v*m,g=(x*n-v*y)/den,h=(u*y-x*m)/den
 if(Math.max(Math.abs(g),Math.abs(h))>.48||1+g+h<.55)throw Error('Angle too steep. Face the screen more directly.')
 return (s,t)=>{
  const w=1+g*s+h*t
  return [(a.x+(b.x*(1+g)-a.x)*s+(d.x*(1+h)-a.x)*t)/w,(a.y+(b.y*(1+g)-a.y)*s+(d.y*(1+h)-a.y)*t)/w]
 }
}
function plane(z,quad,ratio){
 const w=quad?ratio:z.w,h=quad?1:z.h
 const map=quad?project(quad):(u,v)=>[z.x+u*w,z.y+v*h]
 const sq=square(w,h)
 return {w,h,map,sq,point(p,i,shift){
  const [x,y]=sq.map(p,i),xy=map(x/w,y/h)
  return [xy[0]+shift[0],xy[1]+shift[1]]
 }}
}
// Residual-dependent bilateral smoothing in flat regions only.
function smoothFrame(a){
 const out=a.slice()
 for(let y=1;y<111;y++)for(let x=1;x<111;x++){
  const i=y*112+x,p=a[i]
  if(p<8||p>240)continue
  let sum=0,wt=0,lo=p,hi=p
  for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++){
   const b=a[i+112*k+j],d=b-p,w=1/(1+d*d/256)
   sum+=w*b;wt+=w;lo=Math.min(lo,b);hi=Math.max(hi,b)
  }
  const mix=.65*Math.max(0,1-(hi-lo)/66)
  out[i]=Math.round(p+(sum/wt-p)*mix)
 }
 return out
}
// Match textured peripheral patches to the first frame, never to the previous beat.
function landmarks(a){
 const list=[]
 for(let y=16;y<209;y+=16)for(let x=16;x<209;x+=16){
  if(x>56&&x<168&&y>56&&y<168)continue
  let sum=0,ss=0
  for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
   const v=a[(y+dy)*224+x+dx];sum+=v;ss+=v*v
  }
  const score=ss/121-(sum/121)**2
  if(score>220)list.push({x,y,score})
 }
 return list.sort((a,b)=>b.score-a.score).slice(0,32)
}
function translate(ref,now,points){
 const votes=[]
 for(const p of points){
  let best=Infinity,second=Infinity,u=0,v=0
  for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
   let err=0
   for(let k=-5;k<=5;k+=2)for(let j=-5;j<=5;j+=2){
    const a=(p.y+k)*224+p.x+j
    err+=Math.abs(ref[a]-now[a+dy*224+dx])
   }
   if(err<best){second=best;best=err;u=dx;v=dy}else if(err<second)second=err
  }
  if(best<36*14&&best<second*.87)votes.push({...p,u,v})
 }
 let cluster=[]
 for(const a of votes){
  const near=votes.filter(b=>Math.abs(a.u-b.u)<=1&&Math.abs(a.v-b.v)<=1)
  if(near.length>cluster.length)cluster=near
 }
 if(cluster.length<4||cluster.length<votes.length*.6||!cluster.some(a=>cluster.some(b=>Math.hypot(a.x-b.x,a.y-b.y)>84)))return null
 return ['u','v'].map(k=>cluster.map(p=>p[k]).sort((a,b)=>a-b)[Math.floor(cluster.length/2)])
}
function samplePlane(rgba,w,h,plan,shift){
 const out=new Uint8ClampedArray(112*112*4),{dx,dy,k}=plan.sq
 for(let j=0;j<112;j++)for(let i=0;i<112;i++){
  const u=(i+.5-dx)/(plan.w*k),v=(j+.5-dy)/(plan.h*k)
  if(u<0||u>1||v<0||v>1)continue
  const pos=plan.map(u,v),x=pos[0]+shift[0]-.5,y=pos[1]+shift[1]-.5
  if(x<0||x>=w-1||y<0||y>=h-1)continue
  const a=Math.floor(x),b=Math.floor(y),fx=x-a,fy=y-b
  for(let ch=0;ch<3;ch++){
   const ix=(b*w+a)*4+ch,iy=ix+4*w
   out[(j*112+i)*4+ch]=(1-fy)*((1-fx)*rgba[ix]+fx*rgba[ix+4])+fy*((1-fx)*rgba[iy]+fx*rgba[iy+4])
  }
  out[(j*112+i)*4+3]=255
 }
 return out
}
function gray(px){
 const a=new Uint8Array(px.length/4)
 for(let i=0;i<a.length;i++)a[i]=(px[4*i]+px[4*i+1]+px[4*i+2])/3
 return a
}
function agreement(r){return r.reason}

// Find the LV before the EF crop. Trace a few moments through several views of
// the whole picture, keep the location most traces agree on, then reframe so
// the long axis fills a fixed share of the model input. Orientation, zoom and
// position do not matter. Return null rather than guess without agreement.
const lvShare=52
function cropGray(data,w,h,index,box,out,at){
 const base=index*w*h,k=box.side/112,n=Math.max(1,Math.min(3,Math.round(k)))
 // Source pixels and weights along one axis. A negative entry is outside.
 const line=(from,size)=>{
  const low=new Int32Array(112*n).fill(-1),high=new Int32Array(112*n),part=new Float32Array(112*n)
  for(let i=0;i<112*n;i++){
   const u=from+(i+.5)/n*k-.5
   if(u<-.5||u>size-.5)continue
   low[i]=Math.min(size-1,Math.max(0,Math.floor(u)));high[i]=Math.min(size-1,low[i]+1)
   part[i]=Math.min(1,Math.max(0,u-low[i]))
  }
  return {low,high,part}
 }
 const X=line(box.x,w),Y=line(box.y,h),xl=X.low,xh=X.high,xf=X.part,scale=1/(n*n*255)
 for(let j=0;j<112*n;j++){
  if(Y.low[j]<0)continue
  const top=base+Y.low[j]*w,low=base+Y.high[j]*w,f=Y.part[j],row=at+((j/n)|0)*112
  for(let i=0;i<112*n;i++){
   if(xl[i]<0)continue
   const a=data[top+xl[i]],b=data[low+xl[i]]
   const l=a+(b-a)*f,c=data[top+xh[i]],r=c+(data[low+xh[i]]-c)*f
   out[row+((i/n)|0)]+=(l+(r-l)*xf[i])*scale
  }
 }
}
function lvViews(w,h){
 const long=Math.max(w,h),short=Math.min(w,h),boxes=[{x:(w-long)/2,y:(h-long)/2,side:long}]
 const steps=long<short*1.1?[.5]:[0,.25,.5,.75,1]
 for(const side of [short,short*.72])for(const f of steps){
  const main=f*(long-side),across=(short-side)*(side===short?.5:w>h?.15:.5)
  boxes.push(w>=h?{x:main,y:across,side}:{x:across,y:main,side})
 }
 return boxes
}
function lvPlace(p,box){
 // One stray wall point must not discard a moment. Use the axis and the
 // middle of the wall points, then rely on agreement between moments.
 if(p.length!==84||!p.every(Number.isFinite))return null
 const k=box.side/112,at=i=>[box.x+(p[2*i]-.5)*k,box.y+(112.5-p[2*i+1])*k]
 const [ax,ay]=at(0),[bx,by]=at(41),axis=Math.hypot(ax-bx,ay-by)
 // The supported view has the apex up. Reject sideways and tiny structures.
 if(by-ay<axis*.6||axis<box.side*.12||axis>box.side)return null
 let near=0
 for(let i=1;i<41;i++){const [x,y]=at(i);if(Math.hypot(x-(ax+bx)/2,y-(ay+by)/2)<axis*.75)near++}
 return near<32?null:{x:(ax+bx)/2,y:(ay+by)/2,axis}
}
const sameLV=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.25*Math.min(a.axis,b.axis)&&Math.max(a.axis,b.axis)<1.35*Math.min(a.axis,b.axis)
function agreeLV(places){
 let best=[]
 for(const a of places){const near=places.filter(b=>sameLV(a,b));if(near.length>best.length)best=near}
 return best
}
async function locateLV({data,w,h,stacks},trace){
 async function look(box,rows){
  const x=new Float32Array(rows.length*13*12544)
  rows.forEach((row,r)=>row.forEach((index,j)=>cropGray(data,w,h,index,box,x,(r*13+j)*12544)))
  const points=await trace(x,rows.length),found=[]
  for(let r=0;r<rows.length;r++){const a=lvPlace(Array.from(points.subarray(r*84,r*84+84)),box);if(a)found.push(a)}
  return found
 }
 const frameFor=group=>{
  const side=middle(group.map(a=>a.axis))*112/lvShare
  return {x:middle(group.map(a=>a.x))-side/2,y:middle(group.map(a=>a.y))-side/2,side}
 }
 const places=[]
 for(const box of lvViews(w,h))places.push(...await look(box,stacks))
 let group=agreeLV(places)
 if(group.length<3)return null
 let box=frameFor(group)
 for(let i=0;i<2;i++){
  group=agreeLV(await look(box,stacks))
  if(group.length<Math.ceil(stacks.length*.6))return null
  box=frameFor(group)
 }
 return box
}

let pack

function bytes(key){
 if(pack[key] instanceof Uint8Array){const value=pack[key];delete pack[key];return value}
 const bin=atob(pack[key]),a=new Uint8Array(bin.length)
 for(let i=0;i<a.length;i++)a[i]=bin.charCodeAt(i)
 return a
}
async function startModels(special){
 if(!pack)throw Error('Run the installer first.')
 if(!self.ort){
  const lib=URL.createObjectURL(new Blob([bytes('ort.wasm.min.js')],{type:'text/javascript'}))
  importScripts(lib)
  ort.env.wasm.numThreads=1
  ort.env.wasm.proxy=false
  // The Emscripten factory resolves its filename even with bytes in memory.
  // A blob URL cannot act as the base of a relative URL. Supply locateFile.
  const jsURL=source=>URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
  const factoryURL=jsURL(bytes('ort-wasm-simd-threaded.mjs'))
  const binary=bytes('ort-wasm-simd-threaded.wasm')
  const wasmURL=URL.createObjectURL(new Blob([binary],{type:'application/wasm'}))
  ort.env.wasm.wasmPaths={mjs:jsURL(
   'import factory from '+JSON.stringify(factoryURL)+';export default options=>factory({...options,locateFile:()=>'+JSON.stringify(wasmURL)+'})'
  )}
  ort.env.wasm.wasmBinary=binary
 }
 const m={}
 try{
  for(const name of (special==='atria'&&pack['atriav2.onnx']?['atria','atriav2']:special?[special]:modelNames))m[name]=await ort.InferenceSession.create(bytes(name+'.onnx'),{executionProviders:['wasm'],graphOptimizationLevel:'all'})
  return m
 }catch(e){for(const session of Object.values(m))await session.release();throw e}
}
// Only the live border request pads future slots with copies of the current
// frame. Inspect the real history backwards and stop at the last discontinuity.
// Once the LV fills a known part of the input, saturated tissue around it or a
// bright label is not glare. Test the middle of the cavity only.
function liveHistoryStart(data,now,framed=false){
 const size=112*112
 let moving=false,start=now
 for(let t=now;t>=0;t--){
  const base=t*size
  let sum=0,squares=0,change=0,jumps=0,glare=false
  // Sample every other pixel in 144 tiles of 8 by 8 pixels.
  // Ignore the outer margin where fixed labels can survive a signal dropout.
  for(let y=8;y<104;y+=8)for(let x=8;x<104;x+=8){
   let value=0,newer=0,hot=0
   for(let row=0;row<8;row+=2){
    const k=base+(y+row)*112+x
    for(let i=k;i<k+8;i+=2){
     const a=data[i]
     value+=a
     if(a>=245)hot++
     if(t<now){
      const b=data[i+size]
      change+=a>b?a-b:b-a;newer+=b
     }
    }
   }
   if(hot>=8&&(!framed||x>=40&&x<72&&y>=32&&y<72))glare=true
   if(t<now&&Math.abs(value-newer)>16*36)jumps++
   sum+=value;squares+=value*value
  }
  // Block means suppress isolated speckle. These thresholds are preview
  // heuristics, not a clinical quality score.
  if(glare||squares/144-(sum/144)**2<(16*4)**2)break
  if(t<now){
   if(jumps>=36||change>48*48*30)break
   if(change>48*48*.5)moving=true
   if(now-t>=3&&!moving)return -1
  }
  start=t
 }
 return moving?start:-1
}
let models
self.onmessage=async({data:d})=>{
 try{
  if(d.type==='boot'){
   pack=d.pack
   models=await startModels(d.special==='rvAssist'?'atria':d.special||(d.rv?'rv':null))
   self.postMessage({type:'ready'});return
  }
  const {data,end,seq}=d
  if(d.type==='border'){
   const offsets=config.frametracer_offsets
   if(data.length!==offsets.length*12544)throw Error('Incomplete wall preview.')
   const now=offsets.indexOf(0),start=liveHistoryStart(data,now,d.framed===true)
   if(start<0){
    const points=new Float32Array(84)
    self.postMessage({type:'border',seq,points,depth:0},[points.buffer])
    return
   }
   // Replicate the earliest supported sample instead of feeding a prior scene
   // to FrameTracer. No history is retained between requests or camera resets.
   const x=new Float32Array(data.length),session=models.frametracer
   for(let i=start*12544;i<x.length;i++)x[i]=data[i]/255
   for(let i=0;i<start;i++)x.copyWithin(i*12544,start*12544,(start+1)*12544)
   const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',x,[1,offsets.length,112,112])})
   const points=out.points.data.slice()
   // A stray basal point hides only the base when the LV position is known.
   const depth=wallGeometry(points)||(d.framed===true?wallGeometry(points,17):0)
   self.postMessage({type:'border',seq,points,depth},[points.buffer])
   return
  }
  if(d.type==='atria'||d.type==='rvAssist'){self.postMessage({result:await segmentAtria(data,d.T,d.seriesLength,d.type==='rvAssist')});return}
  if(d.type==='plax'){
   const rgb=new ort.Tensor('uint8',new Uint8Array(data),[1,64,112,112,3])
   const {ef}=await models.plax.run({rgb})
   const estimate=ef.data[0]
   if(!Number.isFinite(estimate)||estimate<=0||estimate>=100)throw Error('Unusable PLAX output. Review the view and clip.')
   self.postMessage({result:{ef:estimate}});return
  }
  if(d.type==='frametracer'){
   const session=models.frametracer
   const box=await locateLV(d,async(x,n)=>(await session.run({[session.inputNames[0]]:new ort.Tensor('float32',x,[n,13,112,112])})).points.data)
   self.postMessage({result:{box}});return
  }
  if(d.type==='rv'){self.postMessage({result:await segmentRV(data,d.T)});return}
  let r
  try{r=await infer(data,d.type==='recorded'?d.T:150,models,ort.Tensor,(stage,f,count,total)=>self.postMessage({type:'progress',seq,stage,f,count,total}),SimpsonEF,d.steady===true)}
  catch(e){self.postMessage({seq,reason:e.message,incomplete:/^No complete beat/.test(e.message)});return}
  let low=255,high=0,moving=false
  for(let i=0;i<data.length;i+=5){
   low=Math.min(low,data[i]);high=Math.max(high,data[i])
   if(Math.abs(data[i]-data[i%12544])>5)moving=true
   if(moving&&high-low>12)break
  }
  if(!moving||high-low<=12){
   r.grade='red'
   r.reason='Possible blank or frozen input. No interpretable measurement. '+r.reason
  }
  if(r.skipped)r.reason+=' · '+r.skipped+' incomplete or ambiguous pairs skipped'
  if(d.type==='recorded'){
   if(moving&&high-low>12)r.wall=wallTrack(data,r)
   self.postMessage({result:r});return
  }
  if(d.glare){r.grade='red';r.reason='Possible glare. '+r.reason}
  const pair=r.beats[r.first]?.drawable?r.beats[r.first]:null
  r.reason+= ' · '+r.passed+'/'+r.beats.length+' passed pair checks.'
  if(!pair){self.postMessage({seq,end,ef:r.ef,grade:'red',detail:'No drawable contours. '+r.reason});return}
  r.reason+=' Shown pair '+(r.first+1)+(pair.flag?' (flagged)':'')+'.'
  const grab=i=>data.slice(i*12544,(i+1)*12544)
  self.postMessage({seq,end,ef:r.ef,grade:r.grade,detail:agreement(r),pair,a:grab(pair.ed),b:grab(pair.es)})
 }catch(e){self.postMessage({type:'error',message:e.message})}
}
// Largest 4-connected RV island. Follow exposed pixel edges, preserving
// concavities, then sample the exterior loop at equal perimeter intervals.
function rvBoundary(logits){
 const N=112,labels=new Int32Array(N*N),queue=new Int32Array(N*N)
 let num=0,best=0,size=0,total=0
 for(let i=0;i<labels.length;i++){
  if(labels[i]||!(logits[i]>0))continue
  labels[i]=++num;queue[0]=i;let count=1
  for(let k=0;k<count;k++){
   const p=queue[k]
   for(const j of [p-1,p+1,p-N,p+N]){
    if(Math.abs(j%N-p%N)>1||labels[j]||!(logits[j]>0))continue
    labels[j]=num;queue[count++]=j
   }
  }
  if(count>size){size=count;best=num}
  total+=count
 }
 if(size<40||size>5600)return null
 const edges=new Map(),W=N+1
 let sx=0,sy=0,cut=false
 for(let i=0;i<labels.length;i++)if(labels[i]===best){
  const x=i%N,y=Math.floor(i/N),a=x+W*y
  sx+=x;sy+=y
  if(x===0||x===N-1||y===0||y===N-1)cut=true
  if(labels[i-N]!==best)edges.set(a,a+1)
  if(x===N-1||labels[i+1]!==best)edges.set(a+1,a+1+W)
  if(labels[i+N]!==best)edges.set(a+1+W,a+W)
  if(!x||labels[i-1]!==best)edges.set(a+W,a)
 }
 let boundary=[]
 while(edges.size){
  const start=edges.keys().next().value,loop=[]
  let k=start
  while(edges.has(k)){
   loop.push({x:k%W,y:Math.floor(k/W)})
   const next=edges.get(k);edges.delete(k);k=next
   if(k===start)break
  }
  if(k===start&&loop.length>boundary.length)boundary=loop
 }
 if(boundary.length<18)return null
 const m=boundary.length
 const points=Array.from({length:18},(_,i)=>{
  const j=Math.floor(m*i/18),a=boundary[(j+m-1)%m],b=boundary[j],c=boundary[(j+1)%m]
  return {x:(a.x+2*b.x+c.x)/4,y:(a.y+2*b.y+c.y)/4}
 })
 return {points,size,x:sx/size,y:sy/size,cut,split:size<total*.8}
}
async function segmentRV(data,T){
 const masks=[]
 for(let i=0;i<T;i++){
  const x=new Float32Array(data.subarray(i*12544,(i+1)*12544))
  const input=new ort.Tensor('float32',x,[1,1,112,112])
  const {mask}=await models.rv.run({gray:input})
  masks.push(rvBoundary(mask.data))
  input.dispose?.();mask.dispose?.()
  self.postMessage({type:'progress',stage:'rv',f:(i+1)/T,count:i+1,total:T})
 }
 return {masks}
}

// The segmentation masks are in a normalized 112 x 112 A4C view (RV left).
// Look for a continuous bright ridge near the shared AV boundary. These are
// image-based hinge estimates, not trained landmarks or proof of valve closure.
function atrialArea(points){
 let twice=0
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length]
  twice+=a.x*b.y-b.x*a.y
 }
 return Math.abs(twice)/2
}
function valveHinges(a,v,image,towardSeptum){
 if(!a||!v||v.cut||a.cut||a.split||a.edge<.18)return null
 const range=(p,k)=>[Math.min(...p.map(q=>q[k])),Math.max(...p.map(q=>q[k]))]
 const [top,bottom]=range(a.points,'y'),[apex,base]=range(v.points,'y')
 const [x0,x1]=range(a.points,'x'),w=x1-x0
 if(w<10||bottom-top<10||Math.abs(top-base)>.32*w||top<7||base>102)return null
 const [al,ar]=range(a.points.filter(p=>p.y<=top+(bottom-top)*.3),'x')
 const [vl,vr]=range(v.points.filter(p=>p.y>=base-(base-apex)*.25),'x')
 const l=Math.max(al,vl),r=Math.min(ar,vr)
 if(r-l<Math.max(5,.32*w))return null
 const span=Math.min(w*.57,r-l),cy=(top+base)/2
 // The overlap itself centers a broad valve. Only allow a septal
 // offset when ventricular support is narrow relative to the atrium.
 const cx=(l+r)/2+towardSeptum*Math.min(.06*w,Math.max(0,.66*w-(r-l))*.55)
 const n=Math.max(7,Math.round(span))
 let best=null
 for(let tilt=-5;tilt<=5;tilt++){
  const slope=tilt*.1
  for(let y=cy-2.5;y<=cy+2.5;y+=.5){
   let score=0,hits=0,left=0,right=0
   for(let j=0;j<n;j++){
    const u=span*((j+.5)/n-.5),x=Math.floor(cx+u),row=Math.floor(y+u*slope)
    if(row<5||row>106||x<1||x>110)continue
    const at=d=>image[(row+d)*112+x]
    const ridge=(2*at(0)+Math.max(at(-1),at(1)))/3
    const contrast=ridge-.3*at(-4)-.35*(at(2)+at(4))
    if(contrast>=10){hits++;if(j<n/2)left++;else right++}
    score+=Math.min(90,Math.max(-12,contrast))
   }
   score=score/n-1.8*Math.abs(y-cy)-5*Math.abs(slope)
   if(hits>=n*.55&&left>=n*.18&&right>=n*.18&&score>9&&(!best||score>best.score))best={score,y,slope}
  }
 }
 if(!best)return null
 // A second, open leaflet can make the ridge swing away from both masks.
 if(Math.abs(best.y-cy)>1.7&&towardSeptum*best.slope<-.12)return null
 if(towardSeptum*best.slope<-.25)return null
 const line=x=>best.y+.45+best.slope*(x-cx)
 const hinge=x=>({x,y:line(x)})
 const start=hinge(cx+span/2),end=hinge(cx-span/2)
 // Keep the continuous arc through the atrial roof in clockwise screen order.
 const keep=p=>p.y>line(p.x)+.8&&(Math.abs(p.x-cx)>span*.45||p.y>best.y+.26*(bottom-top))
 const p=a.points,m=p.length,roof=p.findIndex(q=>q.y===bottom)
 let first=roof,last=roof
 while(roof-first<m&&keep(p[(first+m-1)%m]))first--
 while(last-roof<m&&keep(p[(last+1)%m]))last++
 if(last-first>=m-1||last-first<6)return null
 const arc=Array.from({length:last-first+1},(_,j)=>p[(first+j+m)%m])
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 if(distance(arc[0],start)>.37*w||distance(arc.at(-1),end)>.37*w)return null
 const points=[start,...arc,end],ratio=atrialArea(points)/atrialArea(p)
 return ratio>.83&&ratio<1.11?atrialEdge(points,image):null
}

// Pull coarse mask points toward a nearby dark-to-bright boundary. Limit
// movement to one model pixel and leave indistinct edges alone.
function atrialEdge(points,image){
 const pixel=(x,y)=>{
  const u=Math.floor(x),v=Math.floor(y),i=v*112+u
  const row=j=>image[j]*(1-x+u)+image[j+1]*(x-u)
  return row(i)*(1-y+v)+row(i+112)*(y-v)
 }
 return points.map((p,i)=>{
  if(!i||i===points.length-1||Math.min(p.x,p.y,112-p.x,112-p.y)<4)return p
  const a=points[i-1],b=points[i+1],d=Math.hypot(b.x-a.x,b.y-a.y)
  if(d<1)return p
  const nx=(b.y-a.y)/d,ny=(a.x-b.x)/d
  const sample=t=>pixel(p.x-.5+t*nx,p.y-.5+t*ny)
  let best=14,shift=0
  for(let t=-1.5;t<=1.5;t+=.5){
   const inside=sample(t-.7),outside=sample(t+.7)
   const score=outside-inside-.25*inside-7*Math.abs(t)
   if(score>best){best=score;shift=t}
  }
  // Use the cavity side of a resolved step, avoiding the bright wall center.
  const offset=best>14?Math.max(-1,shift*.65-.32):0
  return {x:p.x+nx*offset,y:p.y+ny*offset}
 })
}

// Project each fresh contour into each adjacent image with a reversible
// patch match. Only nearby boundaries can vote. Never carry a prior edit or
// a predicted outline through a gap, across crops, or into a new clip.
function followAtria(masks,data,length){
 const frame=i=>data.subarray(i*12544,(i+1)*12544)
 const distinct=masks.map((_,i)=>{
  if(i%length===0)return false
  const a=frame(i),b=frame(i-1)
  let change=0
  for(let j=0;j<a.length;j++)if(Math.abs(a[j]-b[j])>5&&++change>=30)return true
  return false
 })
 return masks.map((m,i)=>{
  const result={}
  for(const k of ['la','ra']){
   const a=m[k]
   if(!a){result[k]=null;continue}
   const neighbors=[i-1,i+1].filter(j=>{
    const b=masks[j]?.[k]
    return b&&distinct[Math.max(i,j)]&&Math.hypot(a.x-b.x,a.y-b.y)<6&&Math.abs(Math.log(b.size/a.size))<.42
   })
   let matches=0
   const points=a.points.map((p,h)=>{
    const hinge=a.hinges&&(h===0||h===a.points.length-1)
    let x=0,y=0,count=0
    for(const j of neighbors){
     const b=masks[j][k]
     if(hinge&&!b.hinges)continue
     const shift=wallFlow(frame(i),frame(j),Math.round(p.x-.5),Math.round(p.y-.5))
     if(!shift)continue
     const u=p.x+shift[0],v=p.y+shift[1]
     let best=2.6,dx,dy
     const vote=(qx,qy)=>{
      const d=Math.hypot(qx-u,qy-v)
      if(d<best){best=d;dx=qx-u;dy=qy-v}
     }
     if(hinge){
      const q=h===0?b.points[0]:b.points.at(-1)
      vote(q.x,q.y)
     }else{
      for(let t=0;t<b.points.length-(b.hinges?1:0);t++){
       const q=b.points[t],r=b.points[(t+1)%b.points.length],sx=r.x-q.x,sy=r.y-q.y
       const f=Math.max(0,Math.min(1,((u-q.x)*sx+(v-q.y)*sy)/(sx*sx+sy*sy||1)))
       vote(q.x+f*sx,q.y+f*sy)
      }
     }
     if(dx!==undefined){x+=dx;y+=dy;count++}
    }
    if(!count)return p
    matches++
    return {x:p.x+x/(2+count),y:p.y+y/(2+count)}
   })
   result[k]={...a,points,matches,repeat:i%length!==0&&!distinct[i]}
  }
  return result
 })
}
async function segmentAtria(data,T,seriesLength=T,rvOnly=false){
 const masks=[]
 for(let i=0;i<T;i++){
  const x=new Float32Array(data.subarray(i*12544,(i+1)*12544))
  const input=new ort.Tensor('float32',x,[1,1,112,112])
  const {logits}=await models.atria.run({gray:input})
  const labels=new Uint8Array(12544),scores=logits.data
  // Keep v1's right-sided classes while combining the LA evidence.
  let left
  if(models.atriav2){
   const other=await models.atriav2.run({gray:input})
   left=new Uint8Array(12544)
   for(let j=0;j<left.length;j++){
    const score=k=>scores[j+k*12544]+other.logits.data[j+k*12544]
    if(score(2)>Math.max(score(0),score(1),score(3),score(4)))left[j]=1
   }
   other.logits.dispose?.()
  }
  for(let j=0;j<labels.length;j++){
   for(let k=1;k<=4;k++)if(scores[j+12544*k]>scores[j+12544*labels[j]])labels[j]=k
  }
  if(left)for(let j=0;j<labels.length;j++){
   if(labels[j]===2&&!left[j])labels[j]=0
   if(left[j]&&labels[j]!==3&&labels[j]!==4)labels[j]=2
  }
  const [lv,la,ra,rv]=[1,2,3,4].map(k=>rvBoundary(labels.map(x=>+(k===x))))
  // A split ventricular mask can have a larger, anatomically unrelated island.
  const support=ra&&rv?.split?rvBoundary(labels.map((x,i)=>+(x===4&&Math.abs(i%112-ra.x)<22&&i%112<la?.x))):rv
  const usable=(a,b)=>a&&b&&!a.cut&&!a.split&&a.y>b.y+5&&Math.abs(a.x-b.x)<28&&a.size<2400
  const oriented=la&&ra&&la.x>ra.x+5&&lv&&support&&lv.x>support.x
  if(la)la.edge=valveContrast(la,x)
  if(ra)ra.edge=valveContrast(ra,x)
  const draft=(a,b)=>{
   if(!oriented||!usable(a,b))return null
   const points=valveHinges(a,b,x,a===ra?1:-1)
   return {...a,points:points||a.points,hinges:!!points,original:a.points}
  }
  if(rvOnly){
   // Use the built-in four-chamber segmentation as an independent draft.
   // Require the right ventricle to be bounded and on the correct side.
   const ok=oriented&&!support.cut&&!support.split&&support.x<56&&support.y<85&&
    support.x+3<lv.x&&support.y+3<ra.y&&!ra.cut&&!!draft(ra,support)
   masks.push(ok?support:null)
  }else masks.push({la:draft(la,lv),ra:draft(ra,support)})
  input.dispose?.();logits.dispose?.()
  self.postMessage({type:'progress',stage:'atria',f:.92*(i+1)/T,count:i+1,total:T})
 }
 self.postMessage({type:'progress',stage:'tracking',f:.94,count:T,total:T})
 return {masks:rvOnly?masks:followAtria(masks,data,seriesLength)}
}

// Look for a bright boundary between the valve-facing atrial edge and
// the adjacent ventricle. Low contrast can also occur in a valid view.
function valveContrast(mask,image){
 if(!mask)return 0
 const edges=mask.points.filter(p=>p.y<mask.y)
 const values=[]
 for(const p of edges){
  const x=Math.round(p.x),y=Math.round(p.y)
  if(x<2||x>109||y<6||y>105||Math.abs(p.x-mask.x)>Math.sqrt(mask.size)*.34)continue
  const at=j=>(image[j*112+x-1]+image[j*112+x]+image[j*112+x+1])/3
  const edge=Math.max(...[-3,-2,-1,0,1].map(d=>at(y+d)))
  values.push(Math.max(0,edge-(at(y-5)+at(y+4))*.5))
 }
 if(!values.length)return 0
 values.sort((a,b)=>a-b)
 return Math.min(1,values[Math.floor(values.length*.5)]/50)
}

// Recorded review only. FrameTracer supplies a fresh contour at every sample.
// Compare 7x7 patches in adjacent images, requiring a reverse match before
// a neighbor can influence the displayed point. No cumulative propagation.
function wallPatch(from,to,x,y){
 if(x<7||x>104||y<7||y>104)return null
 const base=y*112+x
 let sum=0,squares=0
 for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
  const a=from[base+j*112+i];sum+=a;squares+=a*a
 }
 const variance=squares-sum*sum/49
 if(variance<49*36)return null
 let best=.76,match=null
 for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
  const delta=v*112+u
  let bsum=0,b2=0,ab=0
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
   const index=base+j*112+i,b=to[index+delta]
   bsum+=b;b2+=b*b;ab+=from[index]*b
  }
  const denom=variance*(b2-bsum*bsum/49)
  if(denom<=0)continue
  const score=(ab-sum*bsum/49)/Math.sqrt(denom)-.003*(u*u+v*v)
  if(score>best){best=score;match=[u,v]}
 }
 return match
}
function wallFlow(from,to,x,y){
 const d=wallPatch(from,to,x,y)
 if(!d)return null
 const back=wallPatch(to,from,x+d[0],y+d[1])
 return back&&Math.hypot(d[0]+back[0],d[1]+back[1])<=1?d:null
}
function wallGeometry(p,limit){
 if(p.length!==84||!p.every(Number.isFinite)||p.some(x=>x<1.5||x>111))return 0
 // The apex is 0. Point 41 is the axis reference, outside the wall sequence.
 const dx=p[82]-p[0],dy=p[83]-p[1],length=Math.hypot(dx,dy)
 if(length<5)return 0
 const step=(i,j)=>Math.hypot(p[i*2]-p[j*2],p[i*2+1]-p[j*2+1])
 // If the only discontinuity is the last basal step, leave both ends open.
 const depth=limit??(step(19,20)>.30*length||step(21,22)>.30*length?19:20)
 let width=0
 for(let i=1;i<=depth;i++){
  const a=i*2,b=(41-i)*2
  // Allow the wider turn at the apex. Guard against lateral jumps lower down.
  const maxStep=(i<=4 ? .30 : .22)*length
  if(step(i-1,i)>maxStep||step(i===1?0:42-i,41-i)>maxStep||step(i,41-i)>1.15*length)return 0
  const w=((p[b+1]-p[a+1])*dx-(p[b]-p[a])*dy)/length
  if(w<=0)return 0
  width+=w
 }
 if(width/depth<length*.1)return 0
 // Reject folds, including where a motion-adjusted point crosses a wall.
 const cross=(i,j,k)=>(p[j]-p[i])*(p[k+1]-p[i+1])-(p[j+1]-p[i+1])*(p[k]-p[i])
 const next=a=>a===depth*2?(41-depth)*2:(a+2)%82
 for(let a=0;a<82;a+=2)for(let c=a+2;c<82;c+=2){
  if((a>depth*2&&a<(41-depth)*2)||(c>depth*2&&c<(41-depth)*2))continue
  const b=next(a),d=next(c)
  if(a===d||b===c)continue
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0
 }
 return depth
}
function wallTrack(frames,r){
 const points=new Float32Array(84*r.T),valid=new Uint8Array(r.T)
 const groups=[]
 // Several 50 Hz analysis samples can represent one decoded camera frame.
 for(let t=0;t<r.T;t++){
  const image=frames.subarray(t*12544,(t+1)*12544),last=groups.at(-1)
  if(last&&image.every((v,i)=>v===last.image[i]))last.end=t+1
  else groups.push({image,start:t,end:t+1})
 }
 if(groups.length<3)return {points,valid}
 for(const g of groups){
  const p=new Float32Array(84)
  for(let t=g.start;t<g.end;t++)for(let i=0;i<84;i++)p[i]+=r.points[t*84+i]/(g.end-g.start)
  g.depth=wallGeometry(p)
  if(g.depth)g.p=p
 }
 for(let j=0;j<groups.length;j++){
  const {p,image,start,end}=groups[j]
  if(!p)continue
  const adjacent=[groups[j-1],groups[j+1]].filter(g=>g?.p)
  const limit=Math.hypot(p[0]-p[82],p[1]-p[83])*.18
  const close=adjacent.filter(g=>{
   let n=0
   for(let i=0;i<82;i+=2)if(Math.hypot(p[i]-g.p[i],p[i+1]-g.p[i+1])>limit)n++
   return n<14
  })
  if(!close.length)continue
  const q=p.slice()
  for(let i=0;i<82;i+=2){
   let sx=0,sy=0,n=0
   for(const g of close){
    const x=g.p[i],y=g.p[i+1]
    const d=wallFlow(g.image,image,Math.round(x-1),Math.round(112-y))
    if(!d)continue
    const u=x+d[0]-p[i],v=y-d[1]-p[i+1]
    if(Math.hypot(u,v)>Math.min(3,limit*.5))continue
    sx+=u;sy+=v;n++
   }
   q[i]+=sx/(2+n);q[i+1]+=sy/(2+n)
  }
  const shown=wallGeometry(q)===groups[j].depth?q:p
  for(let t=start;t<end;t++){valid[t]=groups[j].depth;points.set(shown,84*t)}
 }
 // A rejected EF phase should never appear as an accepted contour.
 for(const b of r.beats)if(b.flag)for(const t of [b.ed,b.es]){
  const g=groups.find(g=>g.start<=t&&g.end>t)
  if(g)valid.fill(0,g.start,g.end)
 }
 return {points,valid}
}
