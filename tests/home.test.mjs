import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'

test('homepage links reach the candidate, teaching viewer and blinded setup directly',()=>{
  const html=read('dist/index.html','utf8')
  const nav=html.match(/<nav id=launchers [^>]*>([\s\S]*?)<\/nav>/)[1]
  const links=[...nav.matchAll(/<a href="([^"]+)">([^]*?)<\/a>/g)]
  const targets=[
    ['./rc/','Fellows','id=feedback'],
    ['./study/','Teaching','id="motion"'],
    ['./study/paired.html','Blinded study','id="provision"']
  ]
  assert.equal(links.length,targets.length)
  for(const [i,[path,label,control]] of targets.entries()){
    assert.equal(links[i][1],path)
    assert(links[i][2].includes(label))
    const url=new URL(path,'https://example.org/PocketEcho/')
    assert.equal(url.pathname,'/PocketEcho/'+path.slice(2))
    assert(read('dist/'+path+(path.endsWith('/')?'index.html':''),'utf8').includes(control))
  }
  assert(!read('dist/rc/index.html','utf8').includes('id=launchers'))
  assert(html.includes('id=cam')&&html.includes('id=file'))
  assert(read('dist/sw.js','utf8').includes(createHash('sha256').update(html).digest('hex')))
})
