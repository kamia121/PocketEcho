export const validSurface=surface=>surface==='window'||surface==='browser'
export function setupWindowCapture(openClip){
  const get=id=>document.getElementById(id)
  const panel=get('capturePanel'),preview=get('preview'),pick=get('pickWindow'),start=get('recordWindow')
  const note=text=>get('captureNote').textContent=text
  let stream,recorder,timer,timeout,epoch=0,limit=12
  function reset(){
    epoch++
    clearTimeout(timeout)
    clearInterval(timer)
    if(recorder&&recorder.state!=='inactive')recorder.stop()
    recorder=null
    stream?.getTracks().forEach(t=>t.stop())
    stream=null
    preview.pause()
    preview.srcObject=null
    preview.hidden=start.hidden=true
    pick.hidden=pick.disabled=start.disabled=false
    limit=Number(get('durationChoice').value)
    start.textContent='Record '+limit+' seconds'
  }
  const fail=text=>{reset();note(text)}
  function cancel(){reset();panel.close()}
  if(!navigator.mediaDevices?.getDisplayMedia||!window.MediaRecorder)return
  get('share').hidden=false
  get('share').onclick=()=>{
    reset()
    note('Use a single teaching window or tab. Check the preview before recording.')
    panel.showModal()
  }
  get('abortShare').onclick=cancel
  panel.oncancel=reset
  window.addEventListener('pagehide',cancel)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&stream)fail('Sharing stopped. Keep this page visible while recording.')
  })
  pick.onclick=async()=>{
    const id=++epoch
    pick.disabled=true
    try{
      const feed=await navigator.mediaDevices.getDisplayMedia({
        video:true,audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude'
      })
      if(id!==epoch){feed.getTracks().forEach(t=>t.stop());return}
      stream=feed
      const track=stream.getVideoTracks()[0]
      if(!validSurface(track?.getSettings().displaySurface)||stream.getAudioTracks().length){
        fail('Choose a window or tab only. If your browser cannot identify it, open a video file instead.');return
      }
      track.onended=()=>{if(epoch===id)fail('Window sharing ended. Choose the source again.')}
      preview.srcObject=stream
      preview.hidden=false
      await preview.play()
      if(id!==epoch)return
      pick.hidden=true
      start.hidden=false
      note('Check that the source is playing, with no patient data. Capture will stop automatically.')
    }catch{if(id===epoch)fail('No window captured. Try again or open an MP4 directly.')}
  }
  start.onclick=()=>{
    if(!stream||start.disabled)return
    if(document.hidden)return fail('Keep this tab visible during capture.')
    const id=epoch,chunks=[]
    try{
      recorder=new MediaRecorder(stream)
      const type=recorder.mimeType
      start.disabled=true
      recorder.ondataavailable=e=>{if(id===epoch&&e.data.size)chunks.push(e.data)}
      recorder.onerror=()=>{if(id===epoch)fail('Recording failed. Try a local file.')}
      recorder.onstop=()=>{
        if(id!==epoch)return
        if(!chunks.length)return fail('No usable video. Try a local file.')
        const clip=new Blob(chunks,{type:chunks[0].type||type})
        cancel()
        openClip(clip)
      }
      recorder.start()
      const begin=performance.now()
      note('Recording locally. Keep the loop playing.')
      const tick=()=>{start.textContent=Math.max(0,limit-(performance.now()-begin)/1000).toFixed(1)+' s left'}
      tick()
      timer=setInterval(tick,100)
      timeout=setTimeout(()=>{
        if(id!==epoch)return
        if(recorder.state==='recording')recorder.stop()
        stream.getTracks().forEach(t=>t.stop())
        timeout=setTimeout(()=>{if(id===epoch)fail('Could not finish recording. Try an MP4.')},4000)
      },1000*limit)
    }catch{fail('Recording unavailable. Open a video file instead.')}
  }
}
