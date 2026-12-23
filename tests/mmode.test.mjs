import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {sampleLine,thickening,grayOf}=createRequire(import.meta.url)('../public/mmode.js')
const W=80,H=60
const wall=(thick,dx=0)=>{const a=new Uint8Array(W*H).fill(20);for(let y=0;y<H;y++)for(let x=30+dx;x<30+dx+thick;x++)a[y*W+x]=200;return a}
const width=row=>row.filter(v=>v>110).length/row.length*40
test('a line across a wall shows its thickness and follows picture movement',()=>{
 for(const t of [8,12]){
  assert(Math.abs(width(sampleLine(wall(t),W,H,[20,30],[60,30],160))-t)<=1)
  const moved=sampleLine(wall(t,6),W,H,[20,30],[60,30],160,6,0)
  assert.deepEqual(moved,sampleLine(wall(t),W,H,[20,30],[60,30],160))
 }
 const oblique=sampleLine(wall(8),W,H,[20,10],[60,50],160)
 assert(Math.abs(oblique.filter(v=>v>110).length/160*Math.hypot(40,40)-8*Math.SQRT2)<1.5)
})
test('positions outside the picture are black and never wrap',()=>{
 const row=sampleLine(new Uint8Array(W*H).fill(200),W,H,[-20,30],[20,30],41)
 assert.equal(row[0],0);assert.equal(row[40],200)
})
test('thickness change needs both phases and keeps thinning negative',()=>{
 assert.equal(thickening({t:0,a:.2,b:.3},null),null)
 assert.equal(thickening({t:0,a:.2,b:.2},{t:0,a:.2,b:.3}),null)
 assert.equal(Math.round(thickening({t:0,a:.3,b:.2},{t:.1,a:.2,b:.34}).percent),40)
 assert.equal(Math.round(thickening({t:0,a:.2,b:.3},{t:.1,a:.2,b:.28}).percent),-20)
})
test('gray conversion averages the color channels',()=>assert.deepEqual([...grayOf(new Uint8Array([30,60,90,255,9,9,9,255]))],[60,9]))
