import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const code=name=>fs.readFileSync('dist/'+name,'utf8')
const html=code('index.html'),app=code('app.js')
const chamberCode=code('chambers.js');new vm.Script(chamberCode)
const ids=[...html.matchAll(/ id=(\w+)/g)].map(m=>m[1])
assert.equal(ids.length,new Set(ids).size)
for(const [,id] of (app+chamberCode).matchAll(/\$\('([\w]+)'\)/g))assert.ok(ids.includes(id),id)
for(const name of ['app.js','sw.js','worker.js'])new vm.Script(code(name))
const ctx=vm.createContext({})
vm.runInContext('self=globalThis;'+code('worker.js'),ctx)
const p=Array.from({length:84},(_,i)=>i%2?10+Math.floor(i/2):55)
for(const [values,color] of [[[61],'red'],[[61,62],'yellow'],[[60,65,64],'green'],[[60,70,64],'yellow'],[[60,71,64],'red'],[[-2,50,55],'red']]){
 const r=ctx.assess({beats:values.map(ef=>({ef,ed:1,es:21,pointsED:p,pointsES:p}))},150)
 assert.equal(r.grade,color)
}
assert.throws(()=>ctx.assess({beats:[]},150))
console.log('UI bindings and quality thresholds passed')
// A plausible translated outline can pass the geometry test while tracking the wrong location.
const displaced=p.map((x,i)=>i%2?x:x+18)
const pair=(ef,es=p)=>({ef,ed:1,es:21,pointsED:p,pointsES:es})
const reviewed=ctx.assess({points:Array(50).fill(p).flat(),beats:[pair(83,displaced),pair(58),pair(60)]},50)
assert.equal(reviewed.ef,60)
assert.equal(reviewed.screened,59)
assert.equal(reviewed.grade,'red')
assert.equal(reviewed.passed,2)
assert.ok(reviewed.first!==0)
assert.match(reviewed.beats[0].issues.join(' '),/ES contour/)
const failed=ctx.assess({points:Array(50).fill(p).flat(),beats:[pair(60,displaced),pair(61,displaced)]},50)
assert.equal(failed.screened,null)
assert.equal(failed.passed,0)
assert.equal(failed.grade,'red')
console.log('Contour displacement, raw median and review selection passed')
