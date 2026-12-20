import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const app=readFileSync('public/app.js','utf8')
const motion=readFileSync('public/motion.js','utf8')
const ctx=vm.createContext({})
vm.runInContext(app.slice(app.indexOf('function measure('),app.indexOf('function square('))+motion,ctx)
function shape(w,n=18){
 const path=[]
 for(let i=-n;i<=n;i++)path.push([i*w/18,Math.abs(i)])
 return {path,ends:[n,n]}
}
test('instantaneous area change compares matched arcs and resets on lost tracking',()=>{
 const live=ctx.liveCavity()
 assert.equal(live.add(shape(10),0),null)
 assert.equal(live.add(shape(10),100),null)
 assert.equal(live.add(shape(5,16),200).percent,50)
 assert.equal(live.add(shape(10,15),300).percent,0)
 assert.equal(live.add(shape(10,14),400),null)
 assert.equal(live.add(shape(2),500),null)
 assert.equal(live.add(shape(2),600),null)
 assert.equal(live.add(shape(2),700).percent,0)
 assert.equal(live.add(shape(2),1200),null)
 live.reset()
 assert.equal(live.add(null,1800),null)
})
test('reference window ages out and area never acts as EF or an SV estimate',()=>{
 const live=ctx.liveCavity()
 live.add(shape(10),0)
 let r
 for(let i=1;i<=15;i++)r=live.add(shape(4),i*100)
 assert(Math.abs(r.percent-60)<1e-9)
 assert.equal(live.add(shape(4),1600).percent,0)
 assert(!('ef' in r||'sv' in r))
})
test('full screen follows the displayed contraction and leaves missing intervals blank',()=>{
 const a={ed:3,es:12},b={ed:17,es:23}
 const scan={motion:a,pairs:[a,null,b]}
 assert.equal(ctx.motionForSample(scan,3),a)
 assert.equal(ctx.motionForSample(scan,12),a)
 assert.equal(ctx.motionForSample(scan,16),null)
 assert.equal(ctx.motionForSample(scan,19),b)
 assert.equal(ctx.motionForSample(scan,24),null)
})
