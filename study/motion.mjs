// Compare opposing wall positions along the same indexed Simpson chords.
export const levels=[{name:'Apical',disk:5},{name:'Mid LV',disk:10},{name:'Basal',disk:15}]
export const point=(p,i)=>[p[2*i]-.5,112.5-p[2*i+1]]
export function width(p,i){
 const a=point(p,i),b=point(p,41-i)
 return Math.hypot(a[0]-b[0],a[1]-b[1])
}
export function compareWidths(beat){
 return levels.map(({name,disk})=>{
   const ed=width(beat.pointsED,disk),es=width(beat.pointsES,disk)
   if(!Number.isFinite(ed)||!Number.isFinite(es)||ed<2||es<1)throw Error('Unusable contour')
   return {name,disk,ed,es,delta:ed-es,percent:100*(ed-es)/ed}
 })
}
export function usable(r,glare){
 if(!r||glare!==false||!['green','yellow'].includes(r.grade)||/blank|frozen/i.test(r.reason||'')||
    !Number.isFinite(r.ef)||r.ef<=0||r.ef>=100||!Number.isInteger(r.T)||r.T<50||r.T>200||
    !Array.isArray(r.beats)||r.beats.length<2||r.passed!==r.beats.length)return []
 return r.beats.filter(b=>{
   if(!b||b.flag||b.fallback||!b.drawable||!Number.isFinite(b.ef)||b.ef<=0||b.ef>=100||
      !Number.isInteger(b.ed)||!Number.isInteger(b.es)||b.ed<0||b.ed>=b.es||b.es>=r.T||
      ![b.pointsED,b.pointsES].every(p=>p?.length===84&&p.every(v=>Number.isFinite(v)&&v>=1.5&&v<=111)))return false
   try{compareWidths(b);return true}catch{return false}
 })
}
