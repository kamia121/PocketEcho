import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import '../public/edges.js'
const source=readFileSync('public/app.js','utf8')
const ctx=vm.createContext({PocketEdges})
vm.runInContext(source.slice(source.indexOf('function measure('),source.indexOf('function square('))+
 readFileSync('public/motion.js','utf8'),ctx)
function recorder(){
 const lines=[],dots=[],dashes=[]
 return {lines,dots,dashes,save(){},restore(){},setLineDash(a){dashes.push(a)},
  beginPath(){},moveTo(x,y){lines.push([x,y])},lineTo(x,y){lines.push([x,y])},
  stroke(){},arc(x,y){dots.push([x,y])},fill(){}}
}
test('phase guides close intact and truncated walls at their own safe paired levels',()=>{
 const beat={traceDepth:{ED:20,ES:15}}
 for(const phase of ['ED','ES']){
  const g=recorder(),depth=beat.traceDepth[phase]
  const expected=[[depth,4],[41-depth,4]]
  PocketEdges.closePhase(g,beat,phase,i=>[i,4],.5)
  assert.deepEqual(g.lines,expected)
  assert.deepEqual(g.dots,expected)
  assert.equal(g.dashes[0].length,phase==='ED'?0:2)
 }
})
test('rejected phases and nonfinite points never produce a connecting line',()=>{
 for(const depth of [undefined,0,12,21,NaN]){
  const g=recorder()
  PocketEdges.closePhase(g,{traceDepth:{ED:depth}},'ED',()=>assert.fail('rejected point read'),1)
  assert.equal(g.lines.length,0)
 }
 const g=recorder()
 PocketEdges.drawGuide(g,[[0,0],[NaN,5]],1,false)
 assert.equal(g.lines.length,0)
})
test('motion guide follows measured levels, otherwise only a simple supported polygon',()=>{
 const path=[]
 for(let i=-18;i<=18;i++)path.push([i,Math.abs(i)])
 const frame={path,ends:[18,18]}
 const matched=[path[3],path[33]],g=recorder()
 ctx.drawBase(g,frame,matched,2,3,1)
 assert.deepEqual(g.lines,[[-30,45],[30,45]])
 const initial=recorder()
 ctx.drawBase(initial,frame,null,1,1,1)
 assert.deepEqual(initial.lines,[path[0],path[36]])
 assert.equal(ctx.wallBase({...frame,ends:[10,18]},null),null)
 const folded=path.slice()
 folded[7]=[20,13]
 assert.equal(ctx.wallBase({...frame,path:folded},null),null)
})
