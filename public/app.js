// Screen coordinates in the native video plane. The first and last points are hinge points.
function measure(p,lv){
 if(p.length<6)return 0
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
 let area=0
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length]
  area+=a.x*b.y-b.x*a.y
  if(Math.hypot(a.x-b.x,a.y-b.y)<1)return 0
  for(let j=i+2;j<p.length;j++){
   if(i===0&&j===p.length-1)continue
   const c=p[j],d=p[(j+1)%p.length]
   if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return 0
  }
 }
 if(!lv)return Math.abs(area)/2
 const a=p[0],b=p.at(-1),x=(a.x+b.x)/2,y=(a.y+b.y)/2
 const dist=r=>Math.hypot(r.x-x,r.y-y)
 const apex=p.reduce((u,v)=>dist(u)>dist(v)?u:v),L=dist(apex)
 if(L<=dist(a)*1.1)return 0
 const u=(apex.x-x)/L,v=(apex.y-y)/L
 const q=p.map(r=>({s:(r.x-x)*u+(r.y-y)*v,t:(r.y-y)*u-(r.x-x)*v}))
 let sum=0
 for(let k=0;k<20;k++){
  const s=(k+.5)*L/20,hits=[]
  q.forEach((r,i)=>{
   const z=q[(i+1)%q.length]
   if((r.s>s)!==(z.s>s)) hits.push(r.t+(s-r.s)*(z.t-r.t)/(z.s-r.s))
  })
  if(hits.length!==2)return 0
  sum+=(hits[1]-hits[0])**2
 }
 return Math.PI/4*L/20*sum
}
if(typeof module!=='undefined')module.exports=measure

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
    let beats = [];
    for (let i = 0; i < ed.length; i++) {
      const nxt = i + 1 < ed.length ? ed[i + 1] : 1e9, c = es.filter(function (v) { return v > ed[i] && v < nxt; });
      if (c.length) beats.push({ ed: ed[i], es: c[0] });
    }
    if (!beats.length) {                        // no ED -> ES pair: the frames of largest and smallest FrameTracer volume
      let a = 0, b = 0;
      for (let t = 1; t < T; t++) { if (vol[t] > vol[a]) a = t; if (vol[t] < vol[b]) b = t; }
      beats = [{ ed: a, es: b, fallback: true }];
    }
    return { T: T, points: P, volume: Array.from(vol), beats: beats, edFrames: ed, esFrames: es,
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
function suspect(p){
 const dist=(a,b)=>Math.hypot(p[2*a]-p[2*b],p[2*a+1]-p[2*b+1])
 const L=dist(0,41)
 if(!Number.isFinite(L)||L<5||p.some(x=>x<1.5||x>111))return true
 for(let i=0;i<40;i++)if(i!==20&&dist(i,i+1)>.30*L)return true
 for(let i=1;i<=20;i++)if(dist(i,41-i)>1.15*L)return true
 return false
}
function assess(r,frames){
 const reasons=new Set()
 for(const b of r.beats){
  const why=[]
  if(b.fallback)why.push('Fallback frames, no paired beat')
  if(b.es<=b.ed)why.push('Uncertain phase order')
  if(!Number.isFinite(b.ef)||b.ef<=0||b.ef>=100)why.push('EF outside expected bounds')
  b.drawable=[b.ed,b.es].every(i=>Number.isInteger(i)&&i>=0&&i<frames)&&
   [b.pointsED,b.pointsES].every(a=>a?.length===84&&a.every(Number.isFinite))
  if(!b.drawable||suspect(b.pointsED)||suspect(b.pointsES))why.push('Check contour geometry')
  b.flag=!!why.length
  why.forEach(x=>reasons.add(x))
 }
 const e=r.beats.map(b=>b.ef).filter(Number.isFinite).sort((a,b)=>a-b)
 if(!e.length)throw Error('No finite Simpson EF returned. Try another clip.')
 const n=e.length,m=n>>1,span=e[n-1]-e[0]
 r.ef=n%2?e[m]:e[m-1]/2+e[m]/2
 if(n===1)reasons.add('Only one estimate')
 if(span>10)reasons.add('Wide variation')
 r.grade=reasons.size?'red':n>=3&&span<=5?'green':'yellow'
 r.reason=[...reasons,n+' estimate'+(n===1?'':'s'),...(n>1?['Range '+e[0].toFixed(1)+' to '+e[n-1].toFixed(1)+'% ('+span.toFixed(1)+' points)']:[])].join(' · ')
 return r
}
async function infer(data,T,models,Tensor,progress,api){
 if(T<50||T>200||data.length!==T*112*112)throw Error('Use a 1 to 4 second A4C segment.')
 return assess(await api.analyse(data,T,models,Tensor,config,progress),T)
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

// All model and runtime assets are installed before any cine can be read.

let runId=0,terminateJob=null,display=null,animation=0
const stageKey='pocket-stage-'+location.pathname
let previousStage=''
function checkpoint(s){
 if(s===previousStage)return
 previousStage=s
 try{if(s)localStorage.setItem(stageKey,s);else localStorage.removeItem(stageKey)}catch{}
}
async function sendAssets(w){
 if(!localCache)throw Error('Finish offline setup first.')
 const parts={}
 for(const e of files){
  const res=await localCache.match(new URL(e.name,location.href).href)
  if(!res)throw Error('Missing '+e.name+'. Reopen online.')
  const data=await res.arrayBuffer()
  const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
  if(sum!==e.sum)throw Error('File check failed for '+e.name)
  parts[e.name]=new Uint8Array(data)
 }
 w.postMessage({type:'boot',pack:parts},Object.values(parts).map(a=>a.buffer))
}
function job(data,progress){
 if(terminateJob||worker)throw Error('Wait for the current analysis or stop Live EF.')
 return new Promise((resolve,reject)=>{
  const loc='./worker.js'
  let task,timer,ended=false
  function done(err,result){
   if(ended)return;ended=true;clearTimeout(timer);task?.terminate();terminateJob=null
   if(err)reject(Error(err));else resolve(result)
  }
  function arm(){clearTimeout(timer);timer=setTimeout(()=>done('No response from the model for 60 s. Try a shorter clip.'),60000)}
  terminateJob=()=>done('Stopped')
  try{
   task=new Worker(loc)
   task.onerror=()=>done('Analysis worker stopped. Retry with a shorter recording.')
   task.onmessageerror=()=>done('Unable to read the model result.')
   task.onmessage=({data:d})=>{
    arm()
    if(d.type==='ready'){
     if(!data)return done(null,true)
     task.postMessage({type:'recorded',data,T:data.length/12544})
    }else if(d.type==='progress')progress(d.stage,d.f,d.count,d.total)
    else if(d.result)done(null,d.result)
    else done(d.reason||d.message||'No model result returned.')
   }
   arm();sendAssets(task).catch(e=>done(e.message))
  }catch(e){done(e.message)}
 })
}
function clearCompare(){
 clearInterval(animation);animation=0;display=null
 $('compare').hidden=true;$('delta').textContent='';$('baseline').disabled=false
 $('baseline').hidden=true;$('baseline').onclick=null
 for(const id of ['before','after'])$(id).width=112
}
function paintPair(i){
 if(!display)return
 const {raw,buf,shifts}=display
 const at=i*12544
 for(const id of ['before','after']){
  const g=$(id).getContext('2d'),img=g.createImageData(112,112)
  for(let j=0;j<12544;j++){
   const a=raw[at+j],b=buf[at+j],val=id==='before'?a:$('diff').checked?Math.min(255,Math.abs(b-a)*8):b
   img.data[j*4]=img.data[j*4+1]=img.data[j*4+2]=val;img.data[j*4+3]=255
  }
  g.putImageData(img,0,0)
 }
 $('compareTime').textContent=(i/50).toFixed(2)+' s · shift '+shifts[i].map(x=>x.toFixed(1)).join(', ')+' px'
 $('compareBar').value=i
 $('afterLabel').textContent=$('diff').checked?'Difference ×8':'Model input'
}
function replay(on){
 clearInterval(animation);animation=0
 $('replay').textContent=on?'Pause comparison':'Replay comparison'
 if(on&&display)animation=setInterval(()=>paintPair((+$('compareBar').value+2)%display.T),40)
}
function showCompare(raw,buf,pipe,T,id,blocked){
 let total=0,count=0,max=0,peak=0
 for(let i=0;i<T;i++){
  let d=0
  for(let j=i*12544;j<(i+1)*12544;j++)d+=Math.abs(raw[j]-buf[j])
  if(d)count++
  total+=d
  if(d>max){max=d;peak=i}
 }
 display={raw,buf,T,shifts:pipe.shifts}
 const moved=pipe.shifts.filter(([x,y])=>x||y).length
 $('compare').hidden=false;$('compareBar').max=T-1;$('diff').checked=false
 $('changes').textContent=(count?count+' of '+T+' frames changed · mean absolute change '+(total/buf.length).toFixed(2)+' / 255.':'Inputs identical. No pixel changes.')+
  ($('stabilize').checked?' Stabilization shifted '+moved+' frames.':'')+
  ($('denoise').checked?' Speckle filter on.':'')+(quad?' Perspective applied.':'')
 $('replay').onclick=()=>replay(!animation)
 $('compareBar').oninput=()=>{replay(false);paintPair(+$('compareBar').value)}
 $('diff').onchange=()=>paintPair(+$('compareBar').value)
 replay(false);paintPair(peak)
 if(!count){$('delta').textContent='No separate baseline run needed.';return}
 $('baseline').hidden=false
 $('baseline').onclick=async()=>{
  if(busy||terminateJob||id!==runId)return
  const corrected=display.ef
  replay(false);lock(true);$('baseline').disabled=true
  $('delta').textContent='Analyzing the original full frame...'
  checkpoint('baseline models');meterFor('state',null,'Loading baseline models...')
  try{
   const b=await job(raw,(...args)=>inferMeter('state',...args))
   if(id!==runId)return
   const ef=x=>Number.isFinite(x)?x.toFixed(1)+'%':'unavailable'
   $('delta').textContent='Original ('+(blocked?'red, possible glare':b.grade)+') '+ef(b.ef)+' · corrected '+ef(corrected)+
    (Number.isFinite(b.ef)&&Number.isFinite(corrected)?' · change '+(corrected-b.ef).toFixed(1)+' points. Different does not imply more accurate.':' · '+b.reason)
   meterFor('state',100,'Comparison complete')
  }catch(e){if(id===runId){$('delta').textContent='Baseline unavailable. '+e.message;meterFor('state',null,'')}}
  finally{if(id===runId){checkpoint('');lock(false);$('baseline').disabled=false}}
 }
}

let interrupted=''
try{interrupted=localStorage.getItem(stageKey);localStorage.removeItem(stageKey)}catch{}
function lightFor(id,grade,reason){
 const node=$(id)
 node.className='rating '+grade
 node.textContent=({red:'Red / unreliable raw output. ',yellow:'Yellow / limited agreement. ',green:'Green / consistent estimates. '})[grade]+reason
}
function meterFor(id,percent,title){
 const bar=$(id+'Bar')
 bar.hidden=!title
 if(percent==null)bar.removeAttribute('value')
 else bar.value=Math.floor(percent)
 $(id).textContent=title?(percent==null?'':Math.floor(percent)+'% · ')+title:''
}
function inferMeter(id,stage,f,count,total){
 if(id==='state')checkpoint(stage==='frames'?'tracing frames':'checking pairs')
 const trace=stage==='frames'
 meterFor(id,trace?20+65*f:85+13*f,(trace?'Tracing frames ':'Checking ED/ES pairs ')+count+' / '+total)
}
function resetAI(){terminateJob?.();clearCompare();checkpoint('');$('state').className='';$('median').textContent='';meterFor('state',null,'');analysis=null;clearTrack();$('trackinfo').textContent=''
 runId++
 $('report').hidden=true;$('beats').disabled=false;$('beats').onchange=null;$('beats').replaceChildren()
 for(const id of ['ED','ES']){$(id).width=1;$(id).height=1}
 $('analyze').disabled=false;$('state').textContent=''
}
function moveTo(sec){
 if(!v.seeking&&Math.abs(v.currentTime-sec)<.00001)return Promise.resolve()
 return new Promise((ok,fail)=>{
  const timer=setTimeout(()=>done(true),4000)
  function done(err){clearTimeout(timer);v.removeEventListener('seeked',ready);err?fail(Error('Frame seek failed. Try H.264 MP4.')):ok()}
  function ready(){done(false)}
  v.addEventListener('seeked',ready);v.currentTime=sec
 })
}
function drawReview(id,p,index){
 const canvas=$(id),w=v.videoWidth,h=v.videoHeight
 canvas.width=Math.round(w*Math.min(1,720/Math.max(w,h)));canvas.height=Math.round(h*canvas.width/w)
 const g=canvas.getContext('2d'),pt=i=>analysis.plan.point(p,i,analysis.shifts[index])
 g.scale(canvas.width/w,canvas.height/h);g.drawImage(v,0,0,w,h)
 g.lineWidth=1.8*w/canvas.width;g.strokeStyle=id==='ED'?'#65dfc9':'#ffba62'
 g.beginPath();for(let i=0;i<42;i++)g.lineTo(...pt(i));g.closePath();g.stroke()
 g.globalAlpha=.6;g.lineWidth*=.6;g.beginPath()
 for(let i=0;i<=20;i++){g.moveTo(...pt(i));g.lineTo(...pt(41-i))}
 g.stroke()
}
function lock(b){busy=b;$('beats').disabled=b;$('baseline').disabled=b;$('adjust').inert=b;
 for(const id of ['suggest','crop','uncrop','play','prev','next','bar','lv','rv','view','undo','reset','analyze','cam','file'])$(id).disabled=b
 $('screen').inert=b;$('manual').inert=b;tools()
}
document.getElementById('analyze').onclick=async()=>{
 if(busy||terminateJob)return
 if(stream||!v.src||!lv||view.selectedIndex!==0||!Number.isFinite(v.duration)||!v.videoWidth){$('state').textContent='Load a centered apical four-chamber clip and select LV EF first.';return}
 if(drawing||picking){$('light').textContent='Finish or cancel the crop before analysis.';return}
 v.pause();active='';resetAI();render()
 const id=runId,t0=performance.now(),check=()=>{if(id!==runId)throw Error('Cancelled')}
 const status=s=>{check();$('state').textContent=s}
 lock(true)
 try{
  checkpoint('reading frames');$('proc').textContent=''
  if(v.duration<1)throw Error('Use at least one second of video.')
  const T=Math.floor(Math.min(v.duration,4)*50),buf=new Uint8Array(T*12544),original=new Uint8Array(buf.length)
  let baselineHot=0,blocked=false,glare=false
  const tmp=document.createElement('canvas');tmp.width=tmp.height=112
  const g=tmp.getContext('2d',{willReadFrequently:true}),z=zone(),pipe=pipeline(z);let hot=0
  for(let i=0;i<T;i++){
   if(i%4===0){check();meterFor('state',20*i/T,'Reading frames '+i+' / '+T)}
   await moveTo(i/50);check()
   const orig=frame(g,{x:0,y:0,w:v.videoWidth,h:v.videoHeight})
   original.set(gray(orig),i*12544)
   baselineHot=hotspots(orig).length?baselineHot+1:0
   if(baselineHot>=5)blocked=true
   const px=pipe.input(g)
   const boxes=hotspots(px)
   hot=boxes.length?hot+1:0
   if(hot>=5)glare=true
   const raw=gray(px);buf.set(pipe.filter?smoothFrame(raw):raw,i*12544)
  }
  if(pipe.filter||quad||region||$('stabilize').checked)showCompare(original,buf,pipe,T,id,blocked)
  checkpoint('loading models');meterFor('state',20,'Loading models locally...')
  await new Promise(ok=>setTimeout(ok,30));check()
  const t1=performance.now()
  const r=await job(buf,(...args)=>{check();inferMeter('state',...args)})
  check()
  if(display)display.ef=r.ef
  if(glare||pipe.missed()){
   r.grade='red';r.reason=(glare?'Possible glare. ':'')+(pipe.missed()?pipe.missed()+' frames could not be stabilized. ':'')+r.reason
  }
  checkpoint('drawing contours')
  meterFor('state',99,'Drawing contours...');analysis=pipe;keepTrace(r);lightFor('agreement',r.grade,agreement(r)+' · '+pipe.describe()+' · Original frames shown');const t2=performance.now()
  async function review(i){
   lock(true);$('beats').disabled=true
   try{
    const beat=r.beats[i]
    for(const key of ['ED','ES'])$(key).width=1
    if(!beat.drawable)throw Error('Contours unavailable for this pair.')
    for(const phase of ['ES','ED']){
     check();await moveTo(beat[phase.toLowerCase()]/50);check();drawReview(phase,beat['points'+phase],beat[phase.toLowerCase()])
    }
    $('report').hidden=false
   }catch(e){if(id===runId){
    for(const key of ['ED','ES'])$(key).width=1
    $('proc').textContent=e.message
    lightFor('agreement','red','Review unavailable. '+r.reason)
    $('median').className='red'
   }}finally{if(id===runId){lock(false);$('beats').disabled=false}}
  }
  r.beats.forEach((b,i)=>$('beats').appendChild(new Option('Pair '+(i+1)+' / '+((Number.isFinite(b.ef)?b.ef.toFixed(1)+'%':'No EF')+(b.flag?' / Check':' '))+' / '+(b.ed/50).toFixed(2)+' to '+(b.es/50).toFixed(2)+' s',i)))
  $('beats').onchange=()=>review(+$('beats').value).catch(e=>{if(id===runId){$('report').hidden=true;status(e.message)}})
  $('median').textContent='Raw LV EF '+r.ef.toFixed(1)+'%'
  $('median').className=r.grade;$('report').hidden=false
  const first=Math.max(0,r.beats.findIndex(b=>b.flag));$('beats').value=String(first);await review(first)
  check();meterFor('state',100,'Complete · '+T+' frames · inference '+((t2-t1)/1000).toFixed(1)+' s · total '+((performance.now()-t0)/1000).toFixed(1)+' s')
 }catch(e){if(id===runId){meterFor('state',null,'');lightFor('state','red','No EF. '+e.message);$('report').hidden=true}}
 finally{if(id===runId){checkpoint('');lock(false)}}
}

const $=id=>document.getElementById(id),v=$('v'),c=$('c'),ctx=c.getContext('2d'),bar=$('bar'),view=$('view')
// A conservative highlight detector. The camera can clip bright tissue too.
function hotspots(rgba){
 const n=112,N=n*n,mask=new Uint8Array(N),queue=new Int32Array(N),out=[]
 for(let i=0;i<N;i++){
  const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2]
  if(Math.min(r,g,b)>=245||(r>246&&g>208&&r-b>32))mask[i]=1
 }
 for(let i=0;i<N;i++){
  if(!mask[i])continue
  let size=1,x0=n,x1=0,y0=n,y1=0,warm=0
  queue[0]=i;mask[i]=0
  for(let j=0;j<size;j++){
   const a=queue[j],x=a%n,y=Math.floor(a/n)
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   if(rgba[4*a]-rgba[4*a+2]>32)warm++
   for(const b of [a-1,a+1,a-n,a+n]){
    if(mask[b]&&Math.abs(b%n-x)<=1){mask[b]=0;queue[size++]=b}
   }
  }
  if((size>=38||warm>=16)&&x1-x0>=2&&y1-y0>=2)out.push({x0,x1,y0,y1})
 }
 return out
}
function zone(){
 return region||{x:0,y:0,w:v.videoWidth,h:v.videoHeight}
}
function frame(g,z){
 const {k,dx,dy}=square(z.w,z.h)
 g.fillStyle='black';g.fillRect(0,0,112,112)
 g.drawImage(v,z.x,z.y,z.w,z.h,dx,dy,z.w*k,z.h*k)
 return g.getImageData(0,0,112,112).data
}
let region=null,anchor=null,drawing=false,monitor=0,spots=[]
// Estimate a fixed square around moving image content. Not a view classifier.
function motionBox(frames,w,h){
 const n=112,cols=Array(n).fill(0),rows=Array(n).fill(0)
 for(let i=0;i<n*n;i++){
  let lo=255,hi=0,changes=0,prev=null
  for(const f of frames){
   const value=f[i]
   if(prev!==null&&Math.abs(value-prev)>10)changes++
   prev=value;lo=Math.min(lo,value);hi=Math.max(hi,value)
  }
  if(hi-lo>26&&changes>=3&&lo<210){cols[i%n]++;rows[Math.floor(i/n)]++}
 }
 function bounds(counts){
  const total=counts.reduce((a,b)=>a+b,0)
  if(total<250)return null
  const threshold=Math.max(4,Math.max(...counts)*.07)
  const good=counts.map((c,i)=>c>=threshold&&((counts[i-1]||0)>=threshold||(counts[i+1]||0)>=threshold))
  return [good.indexOf(true),good.lastIndexOf(true)+1]
 }
 const X=bounds(cols),Y=bounds(rows)
 if(!X||!Y||X[0]<0||Y[0]<0)return null
 const {dx,dy,k}=square(w,h)
 const x=(X[0]-dx)/k,y=(Y[0]-dy)/k,bw=(X[1]-X[0])/k,bh=(Y[1]-Y[0])/k
 if(Math.min(bw,bh)<.24*Math.min(w,h))return null
 const pad=Math.max(bw,bh)*.16
 const left=Math.max(0,x-pad),top=Math.max(0,y-pad)
 const box={x:left,y:top,w:Math.min(w,x+bw+pad)-left,h:Math.min(h,y+bh+pad)-top}
 return box.w*box.h<w*h*.93?box:null
}
let track=null,refresh=0
function clearTrack(){
 track=null;cancelAnimationFrame(refresh)
 $('walls').disabled=true;$('walls').textContent='Show LV trace'
}
function markWall(){
 if(!track||!track.on||active||v.seeking||$('screen').inert)return
 const j=Math.round(v.currentTime*50)
 if(j>=track.T)return
 const p=track.exact.get(j)||track.points.subarray(j*84,j*84+84)
 if(suspect(p))return
 const z=zone(),q=square(z.w,z.h)
 ctx.save()
 ctx.lineWidth=2/fit().scale
 ctx.strokeStyle=track.exact.has(j)?'#65dfc9':'#92bfff'
 ctx.beginPath()
 for(let i=0;i<42;i++){
  const [x,y]=analysis.plan.point(p,i,analysis.shifts[j])
  ctx.lineTo(x,y)
 }
 ctx.closePath();ctx.stroke();ctx.restore()
}
function follow(){
 cancelAnimationFrame(refresh)
 if(!track||!track.on||v.paused||v.ended)return
 refresh=requestAnimationFrame(()=>{render();follow()})
}
function keepTrace(r){
 if(r.beats.some(b=>!b.drawable))return
 const exact=new Map()
 for(const b of r.beats){exact.set(b.ed,b.pointsED);exact.set(b.es,b.pointsES)}
 track={points:r.points,exact,T:r.T,on:false}
 $('walls').disabled=false
}
$('walls').onclick=()=>{
 if(!track)return
 track.on=!track.on;$('walls').textContent=track.on?'Hide LV trace':'Show LV trace'
 $('trackinfo').textContent=track.on?'Blue shows frame estimates. Green shows measured phases. Check the border throughout playback.':''
 render();follow()
}
v.addEventListener('play',follow)
$('suggest').onclick=async()=>{clearQuad();$('proc').textContent='';
 if(stream||!v.videoWidth||!Number.isFinite(v.duration)||v.duration<1){$('light').textContent='Record or open a clip of at least one second first.';return}
 v.pause();active='';drawing=false;anchor=null;spots=[];$('crop').textContent='Crop sector';resetAI();lock(true)
 const token=runId,origin=v.currentTime,w=v.videoWidth,h=v.videoHeight
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true}),frames=[]
 try{
  for(let t=0;t<12;t++){
   $('trackinfo').textContent='Checking motion '+(t+1)+' / 12'
   await moveTo(t*Math.min(v.duration,2)/12)
   if(token!==runId)return
   const px=frame(g,{x:0,y:0,w,h}),f=new Uint8Array(12544)
   for(let j=0;j<f.length;j++)f[j]=(px[4*j]+px[4*j+1]+px[4*j+2])/3
   frames.push(f)
  }
  await moveTo(origin)
  if(token!==runId)return
  region=motionBox(frames,w,h)
  $('trackinfo').textContent=region?'Preview crop applied. Play the loop to check the entire sector, apex and annulus before analysis. Use Full frame to undo.':'No clear crop found. Full frame selected. You can crop manually.'
 }catch(e){if(token===runId)$('trackinfo').textContent='Motion check failed. Use a manual crop.'}
 finally{if(token===runId){lock(false);render()}}
}

function clearZone(){
 clearInterval(monitor);region=null;anchor=null;drawing=false;spots=[]
 $('light').textContent='';$('crop').textContent='Crop sector'
}
function preview(){
 const z=zone()
 if(!z.w||!z.h)return
 ctx.save()
 if(region){
  ctx.fillStyle='rgba(0,0,0,.68)'
  ctx.beginPath();ctx.rect(0,0,c.width,c.height);ctx.rect(z.x,z.y,z.w,z.h);ctx.fill('evenodd')
  ctx.strokeStyle='#65dfc9';ctx.lineWidth=2/fit().scale;ctx.strokeRect(z.x,z.y,z.w,z.h)
 }
 if(anchor){
  ctx.fillStyle='#65dfc9';ctx.beginPath();ctx.arc(anchor.x,anchor.y,6/fit().scale,0,7);ctx.fill()
 }
 const {k,dx,dy}=square(z.w,z.h)
 ctx.strokeStyle='#ffad42';ctx.lineWidth=2/fit().scale
 for(const box of spots)ctx.strokeRect(z.x+(box.x0-dx)/k,z.y+(box.y0-dy)/k,(box.x1-box.x0+1)/k,(box.y1-box.y0+1)/k)
 ctx.restore()
}
function watch(){
 clearInterval(monitor)
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true})
 function checkLight(){
  if(document.hidden||v.readyState<2||v.seeking||$('screen').inert||drawing||!v.videoWidth)return
  spots=hotspots(frame(g,zone()))
  $('light').textContent=spots.length?'Possible glare in amber. Move the light or crop outside the sector.':region?'Crop active. Confirm the entire LV stays visible.':stream?'Keep the camera square to the screen. Check the apex for reflections.':''
  render()
 }
 checkLight();monitor=setInterval(checkLight,350)
}
$('crop').onclick=()=>{clearQuad();$('proc').textContent='';
 if(!v.videoWidth||stream){$('light').textContent='Record or open a clip before cropping.';return}
 v.pause();active='';resetAI();spots=[];anchor=null;drawing=!drawing
 $('crop').textContent=drawing?'Cancel crop':'Crop sector'
 $('light').textContent=drawing?'Tap the upper left, then lower right of the whole ultrasound sector. Keep the apex and valve plane.':''
 render()
}
$('uncrop').onclick=()=>{clearQuad();$('proc').textContent='';region=null;anchor=null;drawing=false;spots=[];$('crop').textContent='Crop sector';resetAI();render()}
function mark(x,y){
 if(x<0||y<0||x>c.width||y>c.height)return
 if(!anchor){anchor={x,y};render();return}
 if(x-anchor.x<c.width*.2||y-anchor.y<c.height*.2){anchor=null;$('light').textContent='Too small. Tap upper left, then lower right.';render();return}
 region={x:anchor.x,y:anchor.y,w:x-anchor.x,h:y-anchor.y}
 anchor=null;drawing=false;$('crop').textContent='Crop sector';render()
}

let traces={},active='',lv=true,url='',stream,rec,epoch=0
let worker=null,liveURL='',loopTick=0,ageTick=0,recordTick=0,recordStart=0,pending=false,busy=false
let corners=[],picking=false,quad=null,analysis=null
function tools(){
 const live=!!stream,recording=rec?.state==='recording',clip=!!url&&!!v.videoWidth
 $('cam').textContent=live||pending?'Stop camera':'Camera'
 $('cam').classList.toggle('stop',live||pending)
 $('play').textContent=live?(recording?'Finish recording':'Record 4 s'):v.paused?'Play':'Pause'
 $('play').disabled=busy||(!live&&!clip)||!!worker||!!rec&&!recording
 $('startLive').hidden=!live||!!rec
 $('startLive').textContent=worker?'Stop live EF':'Live EF'
 $('timeline').hidden=!clip
 $('bar').hidden=!clip
 $('time').textContent=live?(recording?Math.min(4,(performance.now()-recordStart)/1000).toFixed(1)+' / 4 s':'Preview'):clip?v.currentTime.toFixed(2)+' s':''
 $('empty').hidden=live||!!url
 $('screen').hidden=!live&&!url
 $('options').hidden=!clip
 $('analyze').disabled=busy||!clip
 $('manual').hidden=!clip
 $('livepanel').hidden=!worker
 $('clearAll').hidden=!url&&!live&&!pending
 $('play').hidden=!live&&!url
 $('bar').value=clip?v.currentTime:0
}
function stopLive(){meterFor('progress',null,'');
 worker?.terminate();worker=null
 if(liveURL)URL.revokeObjectURL(liveURL)
 liveURL='';clearInterval(loopTick);clearInterval(ageTick)
 for(const id of ['liveEF','quality','age','progress'])$(id).textContent=''
 $('still').width=1;$('still').hidden=true;tools()
}
function liveFailure(message){stopLive();$('msg').textContent=message+' Try Record 4 s.'}
function liveStill(a,b,pair){
 const canvas=$('still');canvas.hidden=false;canvas.width=450;canvas.height=224
 const g=canvas.getContext('2d')
 for(const [side,frame,p,color] of [[0,a,pair.pointsED,'#65dfc9'],[226,b,pair.pointsES,'#ffba62']]){
  const img=g.createImageData(112,112)
  for(let i=0;i<frame.length;i++){const t=frame[i];img.data.set([t,t,t,255],4*i)}
  const t=document.createElement('canvas');t.width=t.height=112;t.getContext('2d').putImageData(img,0,0)
  g.drawImage(t,side,0,224,224);g.strokeStyle=color;g.lineWidth=1.5;g.beginPath()
  for(let i=0;i<42;i++)g.lineTo(side+2*(p[2*i]-.5),2*(112.5-p[2*i+1]))
  g.closePath();g.stroke();g.fillStyle=color;g.font='14px system-ui';g.fillText(side?'ES':'ED',side+7,18)
 }
}
function beginLive(){
 if(terminateJob){$('msg').textContent='Wait for model verification.';return}
 const w=worker=new Worker('./worker.js')
 let frames=[],running=false,ready=false,finished=0,invalid=0,lastTime=-1,previousEnd=-Infinity,seq=0
 const tmp=document.createElement('canvas');tmp.width=tmp.height=112
 const g=tmp.getContext('2d',{willReadFrequently:true})
 $('msg').textContent='';meterFor('progress',null,'Loading local models...')
 function invalidate(reason){
  if(!frames.length)meterFor('progress',0,'Waiting for a steady view');finished=0;$('liveEF').className='red';$('liveEF').textContent='EF unavailable';lightFor('quality','red',reason);$('still').hidden=true;$('age').textContent=''
 }
 w.onerror=e=>{if(worker===w)liveFailure('Live worker unavailable.')}
 w.onmessage=({data:d})=>{
  if(worker!==w)return
  if(d.type==='error'){liveFailure(d.message);return}
  if(d.type==='ready'){ready=true;meterFor('progress',0,'Collecting 3 s of A4C...');return}
  if(d.type==='progress'){if(d.seq===seq)inferMeter('progress',d.stage,d.f,d.count,d.total);return}
  running=false;meterFor('progress',100,d.reason?'Window checked · EF unavailable':'Window complete')
  if(d.seq!==seq){meterFor('progress',0,'Collecting fresh frames');return}
  if(d.reason){invalidate(d.reason);return}
  finished=d.end
  if(performance.now()-finished>15000){invalidate('Processing delay exceeds 15 s. Use recorded review.');return}
  $('liveEF').textContent='Raw LV EF '+d.ef.toFixed(1)+'%'
  lightFor('quality',d.grade,d.detail);$('liveEF').className=d.grade
  if(d.pair)liveStill(d.a,d.b,d.pair);else $('still').hidden=true
  age()
 }
 function age(){
  if(!finished)return
  const seconds=(performance.now()-finished)/1000
  if(seconds>15){invalidate('Estimate expired.');return}
  $('age').textContent='Window ended '+seconds.toFixed(1)+' s ago'
 }
 ageTick=setInterval(age,250)
 function collect(){
  if(worker!==w||v.readyState<2||!v.videoWidth)return
  const now=performance.now(),stamp=v.currentTime
  if(frames.length&&now-frames.at(-1).t>180){frames=[];seq++;invalidate('Camera paused. Hold still.')}
  if(stamp===lastTime)return
  lastTime=stamp
  const px=frame(g,{x:0,y:0,w:v.videoWidth,h:v.videoHeight})
  invalid=hotspots(px).length?invalid+1:0
  
  const a=gray(px)
  if(frames.length){
   const before=frames[frames.length-1].a
   let change=0
   for(let i=0;i<a.length;i+=4)change+=Math.abs(a[i]-before[i])
   if(change>3136*24){frames=[];seq++;invalidate('Scene changed. Hold steady.')}
  }
  frames.push({t:now,a,glare:invalid>=3})
  while(frames.length>1&&frames[1].t<now-3000)frames.shift()
  if(ready&&!running&&now-frames[0].t<2980){
   const elapsed=(now-frames[0].t)/1000
   meterFor('progress',20*elapsed/3,'Collecting '+elapsed.toFixed(1)+' / 3.0 s')
  }
  if(!ready||running||frames.length<45||now-frames[0].t<2980||now-previousEnd<1200)return
  const data=new Uint8Array(150*12544)
  let j=0
  for(let i=0;i<150;i++){
   const t=now-2980+20*i
   while(j+1<frames.length&&Math.abs(frames[j+1].t-t)<Math.abs(frames[j].t-t))j++
   data.set(frames[j].a,i*12544)
  }
  running=true;previousEnd=now;meterFor('progress',20,'Tracing frames 0 / 150')
  w.postMessage({type:'infer',data,end:now,seq,glare:frames.some(x=>x.glare)},[data.buffer])
 }
 sendAssets(w).catch(e=>{if(worker===w)liveFailure(e.message)})
 loopTick=setInterval(collect,25);tools()
}
$('startLive').onclick=()=>{
 if(worker)return stopLive()
 if(!stream||rec)return
 try{beginLive()}catch(e){liveFailure(e.message)}
}
$('cam').onclick=async()=>{
 if(stream||pending){release();return}
 release();pending=true;tools();const id=epoch
 try{
 const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
 if(id!==epoch){feed.getTracks().forEach(t=>t.stop());return}
 stream=feed;pending=false;v.srcObject=feed;bar.disabled=true;tools()
 feed.getVideoTracks()[0]?.addEventListener('ended',()=>{if(id===epoch)release()})
 await v.play();if(id!==epoch)return
 $('source').textContent='Center a deidentified A4C. Stop camera discards the live session.'
 }catch{if(id===epoch){release();$('msg').textContent='Camera unavailable. Check Safari permissions or open a clip.'}}
}
$('play').onclick=async()=>{
 if(stream){
  if(worker)return
  if(rec){if(rec.state==='recording'){rec.stop();tools()}return}
  try{
   const id=epoch,chunks=[],r=rec=new MediaRecorder(stream)
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   r.onstop=()=>{if(id===epoch){if(chunks.length)load(new Blob(chunks,{type:r.mimeType}));else{release();$('msg').textContent='No video recorded.'}}}
   r.onerror=()=>{if(id===epoch){release();$('msg').textContent='Recording interrupted.'}}
   r.start();recordStart=performance.now();tools()
   recordTick=setInterval(()=>{if(rec===r){tools();if(performance.now()-recordStart>=4000&&r.state==='recording')r.stop()}},100)
  }catch{release();$('msg').textContent='Recording unavailable. Open a local clip.'}
 }else if(v.paused&&url){active='';await v.play().catch(()=>{$('msg').textContent='Cannot play this format.'})}else v.pause()
}
function invalidateOptions(){
 resetAI();render()
 $('proc').textContent='Settings changed. Analyze again to update the result.'
}
function clearQuad(){
 picking=false;corners=[];quad=null;$('align').textContent='Mark corners'
}
function cornersPreview(){
 if(!corners.length)return
 ctx.save();ctx.strokeStyle=ctx.fillStyle='#ffbd66';ctx.lineWidth=2/fit().scale
 ctx.beginPath()
 for(const p of corners)ctx.lineTo(p.x,p.y)
 if(quad)ctx.closePath()
 ctx.stroke()
 for(const p of corners){ctx.beginPath();ctx.arc(p.x,p.y,4/fit().scale,0,7);ctx.fill()}
 ctx.restore()
}
function addCorner(x,y){
 if(x<0||y<0||x>c.width||y>c.height)return
 corners.push({x,y});render()
 if(corners.length<4){$('proc').textContent='Tap '+['','top right','bottom right','bottom left'][corners.length]+'.';return}
 try{
  project(corners)
  if(corners.some((a,i)=>Math.hypot(a.x-corners[(i+1)%4].x,a.y-corners[(i+1)%4].y)<Math.min(c.width,c.height)*.18))throw Error('Rectangle too small.')
  quad=corners.slice();picking=false;$('align').textContent='Remove correction'
  $('proc').textContent='Perspective set. Check the selected aspect ratio matches the actual image rectangle.'
 }catch(e){clearQuad();$('proc').textContent=e.message}
 render()
}
$('align').onclick=async()=>{
 if(picking||quad){clearQuad();invalidateOptions();return}
 if(!url||busy)return
 resetAI();active='';region=null;drawing=false;anchor=null;$('crop').textContent='Crop sector'
 const id=runId
 v.pause()
 try{await moveTo(0);if(runId!==id)return
 picking=true;$('align').textContent='Cancel corners'
 $('proc').textContent='On the first frame tap top left, top right, bottom right, then bottom left of the rectangular image. Use its true width / height.'
 render()}catch(e){$('proc').textContent=e.message}
}
for(const name of ['stabilize','denoise','aspect'])$(name).onchange=invalidateOptions
function pipeline(z){
 const stabilize=$('stabilize').checked,filter=$('denoise').checked
 const plan=plane(z,quad,+$('aspect').value)
 const shifts=[]
 const temp=document.createElement('canvas');temp.width=temp.height=224
 const g=temp.getContext('2d',{willReadFrequently:true})
 const full=document.createElement('canvas')
 const scale=Math.min(1,448/Math.max(v.videoWidth,v.videoHeight))
 full.width=Math.round(v.videoWidth*scale);full.height=Math.round(v.videoHeight*scale)
 const fg=full.getContext('2d',{willReadFrequently:true})
 let ref,points,maxShift=0,missed=0
 const input=(target)=>{
  let shift=[0,0]
  if(stabilize){
   g.drawImage(v,0,0,224,224)
   const raw=gray(g.getImageData(0,0,224,224).data)
   if(!ref){ref=raw;points=landmarks(ref)}
   let offset=translate(ref,raw,points)
   if(!offset){offset=[0,0];missed++}
   maxShift=Math.max(maxShift,Math.hypot(...offset))
   shift=[offset[0]*v.videoWidth/224,offset[1]*v.videoHeight/224]
  }
  shifts.push(shift)
  if(!quad){
   const moved={...z,x:z.x+shift[0],y:z.y+shift[1]}
   return frame(target,moved)
  }
  fg.drawImage(v,0,0,full.width,full.height)
  const sx=full.width/v.videoWidth,sy=full.height/v.videoHeight
  const scaled={...plan,map:(a,b)=>{const [x,y]=plan.map(a,b);return [x*sx,y*sy]}}
  return samplePlane(fg.getImageData(0,0,full.width,full.height).data,full.width,full.height,scaled,[shift[0]*sx,shift[1]*sy])
 }
 return {input,filter,shifts,plan,missed:()=>missed,describe:()=>[stabilize?'Translation up to '+(maxShift/2.24).toFixed(1)+'%':null,quad?'Perspective corrected':null,filter?'Adaptive smoothing':null].filter(Boolean).join(' · ')||'No image filters'}
}

function reset(){resetAI();lock(false);active='';traces={};render()}
function fit(){
 const scale=Math.min(c.clientWidth/c.width,c.clientHeight/c.height)
 return {scale,x:(c.clientWidth-c.width*scale)/2,y:(c.clientHeight-c.height*scale)/2}
}
function render(){
 const t=traces[active]
 ctx.clearRect(0,0,c.width,c.height);preview();cornersPreview();markWall()
 if(t&&v.paused&&!v.seeking&&Math.abs(t.time-v.currentTime)<.005){
  ctx.strokeStyle=ctx.fillStyle=active==='ed'?'#65dfc9':'#ffba62'
  ctx.lineWidth=2/fit().scale
  ctx.beginPath()
  t.points.forEach(p=>ctx.lineTo(p.x,p.y))
  ctx.closePath();ctx.stroke()
  for(const p of t.points){ctx.beginPath();ctx.arc(p.x,p.y,4/fit().scale,0,7);ctx.fill()}
 }
 for(const k of ['ed','es']){
  $(k).classList.toggle('on',active===k)
  $(k).textContent=(traces[k]?k.toUpperCase()+' '+traces[k].time.toFixed(2)+' s':'Set '+k.toUpperCase())
  $(k).disabled=!!stream||!v.videoWidth||v.seeking
 }
 tools()
 $('help').textContent=t?'Tap from one '+(lv?'mitral':'tricuspid')+' hinge along the endocardium through the apex to the opposite hinge. Use at least 6 points, then check the closing line. '+t.points.length+' points.':'Pause at end-diastole and tap Set ED. Trace the border, then scrub to end-systole and tap Set ES. Tap a saved phase to edit it.'
 const [d,s]=['ed','es'].map(k=>measure(traces[k]?.points||[],lv))
 const ok=d>0&&s>0&&s<d&&traces.es.time-traces.ed.time>.015
 $('result').textContent=ok?((1-s/d)*100).toFixed(1)+'%':''
 $('detail').textContent=(lv?'Single-plane EF · 20 circular disks':view.selectedIndex===1?'RV FAC · focused view':'Exploratory RV area change')+' | '+(ok?'ED '+Math.round(d)+' / ES '+Math.round(s)+(lv?' px³':' px²'):d&&s?'Check phase order and sizes.':'Complete both contours without crossing lines.')
}
function release(){pending=false;clearInterval(recordTick);stopLive();clearQuad();clearZone();$('proc').textContent='';$('stabilize').checked=$('denoise').checked=false;
 epoch++;if(rec?.state==='recording')rec.stop();rec=null
 stream?.getTracks().forEach(t=>t.stop());stream=null
 v.pause();v.srcObject=null;v.removeAttribute('src');v.load()
 if(url)URL.revokeObjectURL(url);url='';$('file').value='';$('source').textContent='';$('msg').textContent=''
 bar.disabled=false;reset()
}
function load(blob){
 release();v.src=url=URL.createObjectURL(blob)
 $('source').textContent='Local clip · check the view before tracing'
 lv=true;$('lv').classList.toggle('on',true);$('rv').classList.toggle('on',false)
 view.selectedIndex=0;v.loop=true;render()
}
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0])}
$('clearAll').onclick=release
v.onerror=()=>{if(v.getAttribute('src'))$('msg').textContent='Cannot decode clip. Try H.264 MP4.'}
v.onloadeddata=async()=>{
 c.width=v.videoWidth;c.height=v.videoHeight;watch()
 if(!stream&&v.duration===Infinity)v.currentTime=1e7
 render()
}
v.ondurationchange=()=>{if(Number.isFinite(v.duration)){bar.max=v.duration;if(v.currentTime>v.duration)v.currentTime=0}}
for(const event of ['play','pause','seeked','timeupdate','seeking'])v.addEventListener(event,render)
function seek(x){if(!stream&&v.src){v.pause();active='';v.currentTime=Math.max(0,Math.min(x,+bar.max));render()}}
bar.oninput=()=>seek(+bar.value)
$('prev').onclick=()=>seek(v.currentTime-.02)
$('next').onclick=()=>seek(v.currentTime+.02)
for(const k of ['ed','es'])$(k).onclick=()=>{
 v.pause();active=k
 if(traces[k])v.currentTime=traces[k].time
 else traces[k]={time:v.currentTime,points:[]}
 render()
}
c.onpointerdown=e=>{
 if((!active&&!drawing&&!picking)||v.seeking||!v.paused||!e.isPrimary)return
 const f=fit(),r=c.getBoundingClientRect(),x=(e.clientX-r.left-f.x)/f.scale,y=(e.clientY-r.top-f.y)/f.scale
 if(picking)return addCorner(x,y)
 if(drawing)return mark(x,y)
 if(x>=0&&x<c.width&&y>=0&&y<c.height)traces[active].points.push({x,y})
 render()
}
$('undo').onclick=()=>{traces[active]?.points.pop();render()}
$('reset').onclick=()=>{delete traces[active];active='';render()}
function mode(isLV){
 lv=isLV;$('lv').classList.toggle('on',lv);$('rv').classList.toggle('on',!lv)
 if(lv)view.selectedIndex=0
 reset()
}
$('lv').onclick=()=>mode(true);$('rv').onclick=()=>mode(false)
view.onchange=()=>mode(view.selectedIndex===0&&lv)
document.onvisibilitychange=()=>{if(document.hidden&&(pending||stream))release()}
window.onpagehide=release
v.onended=()=>{if(!stream&&v.loop&&!$('analyze').disabled){v.currentTime=0;v.play().catch(()=>{})}}
render()
let localCache=null,files=[]
async function offlineCheck(){
 const label=$('offline'),btn=$('verify'),bar=$('saveBar'),meter=$('meter'),sw=navigator.serviceWorker
 btn.disabled=true;bar.hidden=false;bar.removeAttribute('value')
 const home=new URL('./',location.href).href
 const message=({data:d})=>{
  if(d?.kind!=='pe-save'||d.home!==home)return
  label.textContent=d.label;bar.hidden=false;bar.value=Math.floor(100*d.done/d.total)
  meter.textContent=bar.value+'% · '+(d.done/1e6).toFixed(1)+' / '+(d.total/1e6).toFixed(1)+' MB'
 }
 const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches
 try{
  if(!sw||!window.isSecureContext)throw Error('Open the HTTPS address in Safari.')
  sw.addEventListener('message',message)
  let reg=await sw.getRegistration(home)
  if(!reg||reg.scope!==home||!reg.active)reg=await sw.register('./sw.js',{updateViaCache:'none'})
  function offer(){
   if(!reg.waiting||!reg.active)return
   const b=$('update')
   b.hidden=false
   b.onclick=()=>{
    if(stream||busy||url||terminateJob){$('msg').textContent='Discard the current clip or stop the camera before updating.';return}
    if(!reg.waiting)return location.reload()
    sw.addEventListener('controllerchange',()=>location.reload(),{once:true})
    reg.waiting.postMessage('activate')
   }
  }
  function watch(){
   const w=reg.installing
   w?.addEventListener('statechange',()=>{
    if(w.state==='installed'&&reg.active){setTimeout(offer,50);meter.textContent='Update downloaded'}
    if(w.state==='redundant'&&reg.active){label.textContent='Update interrupted. Current version kept.'}
   })
  }
  reg.onupdatefound=watch;watch();offer()
  if(reg.active&&navigator.onLine)reg.update().catch(()=>{})
  const info=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Offline setup timed out.')),150000)
   const channel=new MessageChannel()
   channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)}
   const w=reg.installing
   w?.addEventListener('statechange',()=>{if(w.state==='redundant'&&!reg.active){clearTimeout(timer);reject(Error('Download incomplete.'))}})
   sw.ready.then(r=>r.active.postMessage('status',[channel.port2]))
  })
  const cache=await caches.open(info.key)
  for(const item of info.entries){
   if(!await cache.match(new URL(item.name,home).href))throw Error('Missing '+item.name)
  }
  localCache=cache;files=info.entries.filter(x=>x.name.endsWith('.onnx')||x.name.startsWith('ort'))
  if(standalone)try{await navigator.storage?.persist?.()}catch{}
  bar.value=100;bar.hidden=true;meter.textContent=(info.all/1e6).toFixed(1)+' MB on device'
  label.textContent=standalone?'Ready offline':'Saved in this browser'
  $('installHint').hidden=standalone
  btn.disabled=false
  btn.onclick=async()=>{
   btn.disabled=true
   try{label.textContent='Checking models...';await job(null);label.textContent='All 3 models ready'}
   catch(e){label.textContent=e.message}
   finally{btn.disabled=false}
  }
  offer()
 }catch(e){
  bar.hidden=true;meter.textContent='Connect and retry.'
  label.textContent=e.message
  btn.disabled=false;btn.textContent='Retry setup';btn.onclick=()=>location.reload()
 }
}
if(interrupted)$('msg').textContent="Last analysis interrupted during "+interrupted+". Try a shorter clip."
offlineCheck()
