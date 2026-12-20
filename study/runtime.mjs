const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('')
export async function assets(status){
 if(!isSecureContext||!navigator.serviceWorker)throw Error('Open this page in a secure browser.')
 const base=new URL('./',location.href).href
 const m=await fetch('./build.json',{cache:'no-store'})
 if(!m.ok)throw Error('Study release unavailable')
 const build=await m.json(),{id,...meta}=build
 if(meta.mode!=='rehearsal'||await hex(new TextEncoder().encode(JSON.stringify(meta)))!==id)throw Error('Invalid study release')
 status('Verifying offline files…')
 const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
 if(reg.scope!==base)throw Error('Wrong cache scope')
 const started=Date.now()
 for(;;){
   const worker=reg.active
   if(worker?.state==='activated'){
     const activeId=await new Promise(resolve=>{
       const channel=new MessageChannel()
       const timer=setTimeout(()=>resolve(null),2000)
       channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)}
       worker.postMessage('study-version',[channel.port2])
     })
     if(activeId===id)break
     if(reg.waiting)throw Error('Close all study tabs and reopen for the new version.')
   }
   if(Date.now()-started>150000||(!reg.active&&!reg.installing&&!reg.waiting))throw Error('Connect to finish the verified offline install, then reload.')
   await new Promise(r=>setTimeout(r,250))
 }
 const c=await caches.open('pe-study-v1:'+base+':'+id)
 if(await (await c.match('./.ready'))?.text()!==id)throw Error('Incomplete offline installation. Clear only the study cache and reinstall.')
 const pack={}
 for(const [n,expected] of Object.entries(meta.hashes)){
    const res=await c.match(new URL(n,base).href)
    if(!res)throw Error('Missing offline asset')
    const data=await res.arrayBuffer()
    if(await hex(data)!==expected)throw Error('Offline integrity check failed')
    if(n.startsWith('ort')||n.endsWith('.onnx'))pack[n]=new Uint8Array(data)
 }
 return {build,pack}
}
export async function setup(file,build){
 if(!file||file.size>65536)throw Error('Choose the rehearsal setup file.')
 const data=await file.arrayBuffer()
 if(await hex(data)!==build.setupHash)throw Error('This setup file does not match the study release.')
 const config=JSON.parse(new TextDecoder().decode(data))
 if(config.format!=='PocketEcho rehearsal v1'||config.model.screen.low!==config.gate[0]||config.model.screen.high!==config.gate[1])throw Error('Invalid setup')
 return config
}
