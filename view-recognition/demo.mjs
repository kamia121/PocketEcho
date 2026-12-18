import {frames, side, recognize} from './view.mjs'

const video = document.querySelector('#clip')
const file = document.querySelector('#file')
const result = document.querySelector('#result')
const clear = document.querySelector('#clear')
const canvas = document.createElement('canvas')
canvas.width = canvas.height = side
const ctx = canvas.getContext('2d', {willReadFrequently:true})
let model, url

export async function infer(data) {
  if (!model) {
    ort.env.wasm.numThreads = 1
    ort.env.wasm.wasmPaths = new URL('../public/', import.meta.url).href
    model = await ort.InferenceSession.create('./views.onnx', {executionProviders:['wasm']})
  }
  const input = new ort.Tensor('float32', data, [frames, 1, side, side])
  return (await model.run({frames: input})).logits.data
}

function waitFor(event) {
  return new Promise((resolve, reject) => {
    const controller = new AbortController()
    const options = {signal:controller.signal}
    const timeout = setTimeout(fail, 15000)
    function stop() {
      clearTimeout(timeout)
      controller.abort()
    }
    function fail() {
      stop()
      reject(new Error('Cannot decode this clip. Try a browser-compatible MP4.'))
    }
    video.addEventListener('error', fail, options)
    video.addEventListener(event, () => { stop(); resolve() }, options)
  })
}

function discard() {
  video.pause()
  video.removeAttribute('src')
  video.load()
  if (url) URL.revokeObjectURL(url)
  url = null
  ctx.clearRect(0, 0, side, side)
  video.hidden = clear.hidden = true
  delete result.dataset.view
  result.value = 'Waiting for a clip'
}

clear.onclick = () => { discard(); file.value = '' }
file.onchange = async () => {
  const clip = file.files[0]
  if (!clip) return
  discard()
  file.disabled = true
  result.value = 'Reading clip…'
  try {
    const ready = waitFor('loadedmetadata')
    video.src = url = URL.createObjectURL(clip)
    await ready
    const {videoWidth:w, videoHeight:h, duration} = video
    if (!Number.isFinite(duration) || duration < .5 || !w || !h)
      throw new Error('Choose a clip of at least half a second.')
    const size = Math.min(w, h)
    const data = new Uint8Array(frames * side * side)
    ctx.imageSmoothingQuality = 'high'
    for (let i = 0; i < frames; i++) {
      const done = waitFor('seeked')
      video.currentTime = duration * (i + .5) / frames
      await done
      ctx.drawImage(video, (w-size)/2, (h-size)/2, size, size, 0, 0, side, side)
      const rgba = ctx.getImageData(0, 0, side, side).data
      for (let j = 0; j < side * side; j++) {
        const p = j * 4
        data[i * side * side + j] = Math.round(.299*rgba[p] + .587*rgba[p+1] + .114*rgba[p+2])
      }
    }
    result.value = 'Checking the view…'
    const r = await recognize(data, infer).catch(() => {
      throw new Error('Model unavailable. Check the local ONNX file and runtime.')
    })
    video.currentTime = 0
    video.hidden = false
    result.dataset.view = r.view
    result.value = r.view === 'unknown' ? 'Unknown · ' + r.reason :
      'Suggested ' + r.view + ' · ' + r.votes + ' of ' + frames + ' frames agree. Verify manually.'
  } catch (err) {
    discard()
    result.value = 'Unknown · ' + err.message
  } finally {
    file.disabled = false
    clear.hidden = false
    file.value = ''
  }
}
