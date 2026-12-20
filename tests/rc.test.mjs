import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import vm from 'node:vm'
import {validSurface} from '../rc/capture.mjs'
import {feedbackText} from '../rc/feedback.mjs'
const file=n=>read('dist/rc/'+n,'utf8')
const hash=d=>createHash('sha256').update(d).digest('hex')
test('candidate inventory is scoped, hashed and independent of blinded study',()=>{
  const sw=file('sw.js'),entries=JSON.parse(sw.match(/entries=(\[.*\]);/)[1])
  const html=file('index.html')
  assert.equal(JSON.parse(file('manifest.webmanifest')).scope,'./')
  const ids=[...html.matchAll(/ id=["']?([\w-]+)/g)].map(m=>m[1])
  assert.equal(new Set(ids).size,ids.length)
  for(const e of entries){
    assert.doesNotMatch(e.name,/paired|setup|store|\.pem|\.mp4|\.csv/i)
    if(e.url===e.name)assert.equal(e.sum,hash(read('dist/rc/'+e.name)))
    else assert(e.url.startsWith('https://raw.githubusercontent.com/gowthamaanp/simpsonef/'))
  }
  assert.deepEqual(read('dist/rc/worker.js'),read('public/worker.js'))
  assert.deepEqual(read('dist/index.html'),read('public/index.html'))
  assert.deepEqual(read('dist/study/paired.mjs'),read('study/paired.mjs'))
  assert(!html.includes('paired.html'))
  for(const name of ['feedback.mjs','rc.mjs','capture.mjs']){
    const source=file(name)
    assert.doesNotMatch(source,/\bfetch\(|sendBeacon|XMLHttpRequest|localStorage|indexedDB/)
    for(const [,id] of source.matchAll(/\bget\('([\w-]+)'\)/g))assert(ids.includes(id),id)
  }
})
test('window capture accepts only a window or tab and feedback ignores unrecognized content',()=>{
  for(const mode of ['window','browser'])assert(validSurface(mode))
  for(const mode of ['monitor','screen','',undefined])assert(!validSurface(mode))
  const data=feedbackText(new Set(['0/Phone file','unknown','1/Playback','2/Choosing a segment']))
  assert.match(data,/Phone file/)
  assert.match(data,/Choosing a segment/)
  assert.doesNotMatch(data,/unknown/)
})
test('A4C LV selection defaults to four seconds, accepts a shorter clip and preserves a reviewer selection',()=>{
  const app=file('app.js')
  const env=vm.createContext({v:{duration:12},clipRanges:new Map(),longScans:new Set()})
  vm.runInContext(app.slice(app.indexOf('function scanRange('),app.indexOf('function loopingRange(')),env)
  assert.equal(env.scanRange('lv').length,4)
  assert.equal(env.scanRange('lv').start,0)
  env.clipRanges.set('lv',{start:6.5,length:4})
  assert.equal(env.scanRange('lv').end,10.5)
  env.clipRanges.set('lv',{start:10,length:8})
  assert.equal(env.scanRange('lv').start,8)
  env.v.duration=1.5
  assert.equal(env.scanRange('lv').length,1.5)
  assert.equal(env.scanRange('rv').length,1.5)
})
