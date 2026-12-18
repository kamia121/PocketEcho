import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const api=vm.createContext({})
vm.runInContext(fs.readFileSync(new URL('../public/motion.js',import.meta.url),'utf8'),api)

// Render the wall independently of the predicted samples. The true edge
// tapers between chords 16 and 17 and then runs parallel to the axis.
const angles=[0,-.31,-.18,.11,.25]
function frame(j,{visible=[true,true],gap=-1,valve=null,turn=2.7,angle=0}={}){
 const x0=55+j%4,y0=92-j%3,c=Math.cos(angle),s=Math.sin(angle)
 const point=(z,w)=>[x0+c*w+s*z,y0+s*w-c*z]
 const radius=(z,side)=>16+side+j%2-turn*Math.max(0,Math.min(1,(z-48)/3))
 const p=[...point(0,0)]
 for(let i=1;i<=40;i++){
  const z=3*Math.min(i,41-i),side=Number(i>20)
  p.push(...point(z,(side?1:-1)*radius(z,side)*Math.min(z/15,1)))
 }
 p.push(...point(60,0))
 const image=new Uint8Array(112*112)
 for(let i=0;i<image.length;i++){
  const x=i%112+1-x0,y=112-Math.floor(i/112)-y0
  const z=s*x-c*y,w=c*x+s*y,side=Number(w>0)
  const r=radius(z,side)
  const wall=z>=15&&z<=(visible[side]?60:48)&&Math.abs(w)>=r&&Math.abs(w)<r+6
  const missing=side===gap&&z>=50&&z<=53
  const leaflet=valve!==null&&Math.abs(z-valve)<.6&&Math.abs(w)<=16
  image[i]=(wall&&!missing||leaflet?155:20)+(i*17+j*7)%11
 }
 return {p:Float32Array.from(p),image}
}

function review(input,prev,depth=20){
 const {p,image}=input,before=p.slice(),pixels=image.slice()
 const hinges=api.mitralHinges(p,image,prev)
 const ends=api.apicalLimits(p,depth,image,hinges)
 const profile=api.apicalProfile(p,ends)
 assert.deepEqual(p,before)
 assert.deepEqual(image,pixels)
 assert.ok(ends)
 for(const side of [0,1])assert.equal(profile.widths[4+side].at(-1)[0],ends[side])
 return {hinges,ends:[...ends]}
}

test('visible, asymmetric and obscured hinges are evaluated anew on each side',t=>{
 let prev,missed=0,visibleEnds=0,unsupported=0,hiddenEnds=0
 for(let j=0;j<5*angles.length;j++){
  const visible=[[true,true],[true,false],[false,false],[false,true],[true,true]][j%5]
  const {hinges,ends}=review(frame(j,{visible,angle:angles[Math.floor(j/5)]}),prev)
  prev=hinges
  for(const side of [0,1]){
   assert.equal(Boolean(hinges[side]),visible[side])
   if(visible[side]){
    visibleEnds++
    if(ends[side]<18)missed++
   }else{
    hiddenEnds++
    if(ends[side]>16)unsupported++
   }
   assert.ok(ends[side]>=16&&ends[side]<=18)
  }
 }
 t.diagnostic('Missed visible endpoints '+missed+'/'+visibleEnds+', unsupported extensions '+unsupported+'/'+hiddenEnds)
 assert.equal(unsupported,0)
 assert.equal(missed,0)
})

test('a visible corner across a gap cannot restore missing wall',()=>{
 for(const side of [0,1]){
  const {hinges,ends}=review(frame(side,{gap:side}))
  assert.ok(hinges[side])
  assert.equal(ends[side],16)
  assert.equal(ends[1-side],18)
 }
})

test('valve exclusion takes precedence over wall evidence',t=>{
 let crossings=0,checked=0
 for(const valve of [49,51,53,54,55,57]){
  for(const [j,angle] of angles.entries()){
   const {ends}=review(frame(j,{valve,angle}))
   for(const end of ends){
    checked++
    if(end*3>=valve)crossings++
    assert.ok(end>=14)
   }
  }
 }
 t.diagnostic('Valve crossings '+crossings+'/'+checked)
 assert.equal(crossings,0)
})

test('keep the worker depth, axis buffer and geometric exclusions',()=>{
 assert.deepEqual(review(frame(0),null,17).ends,[17,17])
 assert.deepEqual(review(frame(0,{turn:0})).ends,[18,18])
 assert.deepEqual(review(frame(0,{turn:5})).ends,[16,16])
 // A second inward turn must not be admitted after a supported one.
 const folded=frame(0)
 folded.p[2*(41-18)]-=3
 assert.deepEqual(review(folded).ends,[18,17])
 const {p,image}=frame(0)
 assert.deepEqual([...api.apicalLimits(p,20,image)],[16,16])
 assert.deepEqual([...api.apicalLimits(p,20,null,api.mitralHinges(p,image))],[16,16])
})
