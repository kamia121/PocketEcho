import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

test('phone view keeps the image, playback and primary controls together',t=>{
 if(!process.env.CI&&!process.env.CHROME_BIN)return t.skip('Run in CI or set CHROME_BIN')
 const dir=mkdtempSync(join(tmpdir(),'pocket-echo-phone-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
 const file=join(dir,'phone.html')
 const html='<!doctype html><style>'+read('style.css')+'</style><body>'+
  read('index.html').split('<header>')[1].split('<script')[0].replace(/^/,'<header>')
 writeFileSync(file,`<!doctype html><iframe></iframe><output></output><script>
 const frame=document.querySelector('iframe'),doc=frame.contentDocument,fail=[]
 doc.open();doc.write(${JSON.stringify(html)});doc.close()
 const el=id=>doc.getElementById(id)
 const show=(ids,visible)=>ids.split(' ').forEach(id=>el(id).hidden=!visible)
 show('empty',false)
 show('clipTitle clearAll plane chambers screen timeline bar play time quick options manual clipRange',true)
 el('clipMenu').open=false
 el('time').textContent='10.25 s'
 el('interval').textContent='10.25 s to 12.25 s'
 el('rvRun').textContent='Download & analyze RV'
 el('autoRun').textContent='Analyze LA + RA'
 el('area').textContent='Trace LA here'
 for(const [w,h] of [[320,568],[344,800],[375,667],[390,844],[430,932]]){
  frame.width=w;frame.height=h
  for(const mode of ['lv','rv','la','edit']){
   const atrial=mode==='la',edit=mode==='edit'
   show('phases',!atrial);show('atrial autoAction autoPane',atrial)
   show('rvAction rvPane',mode==='rv');show('runBox',mode==='lv')
   show('editRow hint focusView',edit)
   el('hint').textContent=edit?'RV · ED · 16 points':''
   const ids=atrial?['area','autoRun','autoHere']:['ed','es',...(edit?['undo','addPoint','reset']:[mode==='rv'?'rvRun':'analyze'])]
   for(const id of ['play','prev','next','bar',...ids]){
    const button=el(id),b=button.getBoundingClientRect()
    const hit=doc.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
    if(b.bottom>h||b.width<43.9||b.height<43.9||!button.contains(hit))
     fail.push([w,mode,id,b.bottom,b.width,b.height,hit?.id])
   }
   const image=el('viewport').getBoundingClientRect()
   if(image.width<w-20||image.height<h*.40||doc.documentElement.scrollWidth>w)
    fail.push([w,mode,image.width,image.height,doc.documentElement.scrollWidth])
  }
 }
 document.querySelector('output').textContent=JSON.stringify(fail)
 </script>`)
 const out=execFileSync(process.env.CHROME_BIN||'google-chrome',['--headless','--disable-background-networking',
  '--no-first-run','--user-data-dir='+dir,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']})
 assert.equal(out.match(/<output>(.*?)<\/output>/)?.[1],'[]')
})
