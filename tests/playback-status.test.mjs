import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const chrome=process.env.CHROME_BIN || (process.platform==='darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome')

test('LV playback status stays on one line without shifting the panel',t=>{
  try { execFileSync(chrome,['--version']) }
  catch (e) { if(e.code==='ENOENT')return t.skip('Set CHROME_BIN to run the browser check'); throw e }
  const dir=mkdtempSync(join(tmpdir(),'pocket-echo-status-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
  const wall=read('index.html').split('<div id=wallReview hidden>')[1].split('<details id=segmentMap')[0]
  const file=join(dir,'status.html')
  writeFileSync(file,`<!doctype html><meta charset=utf-8><iframe height=900></iframe><output></output>
    <script>
    const frame=document.querySelector('iframe'), doc=frame.contentDocument
    doc.open()
    doc.write(\`<!doctype html><style>${read('style.css')}</style>
      <main><section><div id=wallReview>${wall}</section></main>\`)
    doc.close()
    const statusRow=doc.querySelector('#wallStatus'), panel=doc.querySelector('#motionPanel')
    const failures=[]
    for(const width of [320,375,390,430,768,1280]){
      frame.width=width
      statusRow.textContent=''
      const top=panel.getBoundingClientRect().top
      if(!top || !statusRow.clientHeight) failures.push([width,'missing layout'])
      for(const text of ['LV border · valve buffer · 3 / 150 samples',
        'Glare possible · Partial LV border · check base · ES · 123 / 150 samples',
        'Border withheld · 15 / 150 samples','']){
        statusRow.textContent=text
        if(panel.getBoundingClientRect().top!==top || statusRow.scrollHeight>statusRow.clientHeight+1 ||
           doc.documentElement.scrollWidth>width) failures.push([width,text])
        if(statusRow.scrollWidth>statusRow.clientWidth){
          statusRow.scrollLeft=statusRow.scrollWidth
          if(!statusRow.scrollLeft || statusRow.tabIndex<0) failures.push([width,'inaccessible overflow'])
          statusRow.scrollLeft=0
        }
      }
    }
    document.querySelector('output').textContent=JSON.stringify(failures)
    </script>`)
  const html=execFileSync(chrome,['--headless','--disable-background-networking','--no-first-run',
    '--user-data-dir='+dir,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']})
  assert.equal(html.match(/<output>(.*?)<\/output>/)?.[1],'[]')
})
