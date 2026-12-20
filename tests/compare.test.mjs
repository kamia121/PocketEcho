import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {normalize,report} from '../compare/ratings.mjs'

test('interface scorecard exports only the fixed choices, including partial ratings',()=>{
  assert.deepEqual(normalize(null),['','','',''])
  const input=['Test 2','Neither','Tie','NOT_ALLOWED','Test 1']
  assert.deepEqual(normalize(input),['Test 2','Neither','Tie',''])
  assert.match(report(input),/Overall preference — Unrated/)
  assert.doesNotMatch(report(input),/NOT_ALLOWED/)
  assert.match(report(['Test 1']),/Opening or recording a loop — Test 1/)
})

test('two viewer links, separate offline inventory, no study setup or recorder',()=>{
  const dir='dist/compare/'
  const files=['compare.mjs','index.html','ratings.mjs','style.css']
  assert.deepEqual(readdirSync(dir).sort(),[...files,'sw.js'].sort())
  const html=read(dir+'index.html','utf8')
  assert.deepEqual([...html.matchAll(/<a href="([^"]+)"/g)].map(m=>m[1]),['../','../study/'])
  assert.doesNotMatch(html,/paired.html|<form|type="file"/)
  const sw=read(dir+'sw.js','utf8')
  const assets=JSON.parse(sw.match(/^const assets=(.*),revision=/)[1])
  assert.deepEqual(Object.keys(assets),files)
  for(const file of files)assert.equal(assets[file],createHash('sha256').update(read(dir+file)).digest('hex'))
  assert(!read('dist/sw.js','utf8').includes('compare/'))
  assert(!read('dist/study/build.json','utf8').includes('compare/'))
  assert.deepEqual(read('dist/index.html'),read('public/index.html'))
  assert.deepEqual(read('dist/study/index.html'),read('study/index.html'))
})
