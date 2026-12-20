import {questions,options,normalize,report} from './ratings.mjs'
const byId=id=>document.getElementById(id)
const key='PocketEcho.interface.v1'
let answers=normalize()
try{answers=normalize(JSON.parse(sessionStorage.getItem(key)))}catch{}
function refresh(){
  const n=answers.filter(Boolean).length
  byId('count').textContent=n+' / '+questions.length
  byId('save').disabled=byId('clear').disabled=!n
}
function persist(){
  refresh()
  try{
    if(answers.some(Boolean))sessionStorage.setItem(key,JSON.stringify(answers))
    else sessionStorage.removeItem(key)
  }catch{
    byId('privacy').textContent='Tab storage unavailable. Save a text file before leaving. Nothing is submitted.'
  }
}
questions.forEach((q,i)=>{
  const group=document.createElement('fieldset')
  const legend=document.createElement('legend')
  legend.textContent=q
  const row=document.createElement('div')
  row.className='choices'
  for(const option of options){
    const label=document.createElement('label')
    const input=document.createElement('input')
    input.type='radio'
    input.name='answer'+i
    input.checked=answers[i]===option
    input.onchange=()=>{answers[i]=option;persist()}
    const text=document.createElement('span')
    text.textContent=option
    label.append(input,text)
    row.append(label)
  }
  group.append(legend,row)
  byId('ratings').append(group)
})
refresh()
byId('clear').onclick=()=>{
  if(!confirm('Clear the ratings in this tab? Saved files will stay on your device.'))return
  answers=normalize()
  for(const el of document.querySelectorAll('input'))el.checked=false
  persist()
}
byId('save').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([report(answers)],{type:'text/plain;charset=utf-8'}))
  link.download='PocketEcho-interface.txt'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
async function install(){
  const worker=await navigator.serviceWorker.register('./sw.js',{scope:'./'})
  const start=Date.now()
  while(worker.active?.state!=='activated'){
    if(Date.now()-start>30000||(!worker.active&&!worker.installing&&!worker.waiting))throw Error('Install incomplete')
    await new Promise(resolve=>setTimeout(resolve,150))
  }
  byId('offline').textContent='Comparison page saved. Check each viewer separately.'
}
install().catch(()=>{byId('offline').textContent='Offline access to this page is unconfirmed. Reload online to retry.'})
