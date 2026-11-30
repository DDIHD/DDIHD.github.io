/**
 * Biologie demo: example recordings (Wikimedia Commons / xeno-canto, CC BY-SA 4.0) → own spectrogram
 * rendering → BirdNET (birdnet-worker.js, TF.js WebGL) → pooled top species, threshold, location prior.
 */
import { $, el, fitCanvas, forwardKeys, gate, isEnglish, mulberry32, pct, renderBars, t, translate } from '../fach-common/fach.js'

const SR = 48000
const MAX_SECONDS = 30
const HEIDELBERG = { latitude: 49.41, longitude: 8.69 }
const GEO_MIN = 0.03 // BirdNET's default location filter threshold
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/'
const CLIPS = [
  { key: 'amsel', de: 'Amsel', en: 'Blackbird', url: `${COMMONS}6/6d/Turdus_merula_-_Common_Blackbird_XC536573.mp3`, credit: 'Marie-Lan Taÿ Pamart, XC536573' },
  { key: 'kohlmeise', de: 'Kohlmeise', en: 'Great tit', url: `${COMMONS}4/47/Parus_major_-_Great_Tit_XC402093.mp3`, credit: 'Vincent Ollivier, XC402093' },
  { key: 'rotkehlchen', de: 'Rotkehlchen', en: 'Robin', url: `${COMMONS}d/df/Erithacus_rubecula_-_European_Robin_XC509375.mp3`, credit: 'Marie-Lan Taÿ Pamart, XC509375' },
  { key: 'mix', de: 'Gemisch', en: 'Mixture', mix: ['amsel', 'kohlmeise'] }
]
const MONTHS = isEnglish
  ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  : ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

translate()
forwardKeys()

const state = { clip: null, pcm: null, pooled: null, windows: 0, geoReady: false, mic: null }
const decoded = new Map()
let worker = null

// ------------------------------------------------------------------ model loading (gate)
function startWorker(progress) {
  return new Promise((resolve, reject) => {
    const lang = isEnglish ? 'en_uk' : 'de'
    worker = new Worker(new URL(`./birdnet-worker.js?lang=${lang}`, import.meta.url))
    worker.onerror = (e) => reject(new Error(e.message || 'Worker error (WebGL?)'))
    worker.onmessage = ({ data }) => {
      if (data.message === 'load_model') progress(data.progress / 100, t('Lade BirdNET-Modell (≈ 51 MB) …', 'Loading BirdNET model (≈ 51 MB) …'))
      else if (data.message === 'warmup') progress(0.72, t('Modell aufwärmen …', 'Warming up …'))
      else if (data.message === 'load_geomodel') progress(0.9, t('Lade Standortmodell (≈ 7 MB) …', 'Loading location model (≈ 7 MB) …'))
      else if (data.message === 'load_labels') progress(0.95, t('Lade Artnamen …', 'Loading species names …'))
      else if (data.message === 'loaded') { worker.onmessage = onWorkerMessage; resolve() }
    }
  })
}

function onWorkerMessage({ data }) {
  if (data.message === 'segments') state.windows = data.segments.length
  else if (data.message === 'pooled') { state.pooled = data.pooled; renderResults(); setStatus('') }
  else if (data.message === 'area-scores') state.geoReady = true
}

// ------------------------------------------------------------------ audio
async function decodeUrl(url) {
  if (decoded.has(url)) return decoded.get(url)
  const buf = await (await fetch(url)).arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, SR)
  const audio = await ctx.decodeAudioData(buf)
  const pcm = await resample(audio)
  decoded.set(url, pcm)
  return pcm
}

/** Mono, 48 kHz, at most MAX_SECONDS. */
async function resample(audio) {
  const length = Math.min(Math.ceil(audio.duration * SR), MAX_SECONDS * SR)
  const off = new OfflineAudioContext(1, length, SR)
  const src = off.createBufferSource()
  src.buffer = audio
  src.connect(off.destination)
  src.start()
  return (await off.startRendering()).getChannelData(0).slice()
}

function rms(x) {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i] * x[i]
  return Math.sqrt(s / x.length) || 1e-6
}

/** Adds low-frequency "street" noise (integrated white noise + rumble) at `level` × signal RMS. */
function withNoise(pcm, level) {
  if (!level) return pcm
  const rand = mulberry32(7)
  const out = new Float32Array(pcm.length)
  let brown = 0
  const noise = new Float32Array(pcm.length)
  for (let i = 0; i < pcm.length; i++) {
    brown = 0.995 * brown + 0.05 * (rand() * 2 - 1)
    noise[i] = brown + 0.15 * (rand() * 2 - 1) + 0.3 * Math.sin((2 * Math.PI * 70 * i) / SR)
  }
  const g = (level * rms(pcm)) / rms(noise)
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] + g * noise[i]
  return out
}

async function clipPcm(clip) {
  if (!clip.mix) return decodeUrl(clip.url)
  const parts = await Promise.all(clip.mix.map((k) => decodeUrl(CLIPS.find((c) => c.key === k).url)))
  const len = Math.min(...parts.map((p) => p.length), 15 * SR)
  const out = new Float32Array(len)
  parts.forEach((p, j) => { const g = j === 0 ? 1 : 0.9 * (rms(parts[0]) / rms(p)); for (let i = 0; i < len; i++) out[i] += g * p[i] })
  return out
}

// ------------------------------------------------------------------ spectrogram (own FFT)
function fftMag(frame) {
  const n = frame.length
  const re = Float64Array.from(frame, (v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))))
  const im = new Float64Array(n)
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k)
        const a = i + k, b = a + len / 2
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi
      }
    }
  }
  const out = new Float32Array(n / 2)
  for (let i = 0; i < n / 2; i++) out[i] = Math.log10(re[i] * re[i] + im[i] * im[i] + 1e-10)
  return out
}

const PALETTE = (() => {
  // white → lilac → primary purple → near black (design palette as a colormap)
  const stops = [[255, 255, 255], [240, 220, 250], [211, 131, 248], [111, 62, 134], [40, 20, 50]]
  return Array.from({ length: 256 }, (_, i) => {
    const p = (i / 255) * (stops.length - 1)
    const k = Math.min(stops.length - 2, Math.floor(p))
    const f = p - k
    return stops[k].map((v, c) => Math.round(v + (stops[k + 1][c] - v) * f))
  })
})()

let specImage = null
function computeSpectrogram(pcm) {
  const N = 1024
  const hop = 1024
  const bins = Math.floor((12000 / (SR / 2)) * (N / 2)) // up to 12 kHz
  const frames = Math.max(1, Math.floor((pcm.length - N) / hop))
  const cols = []
  let lo = Infinity, hi = -Infinity
  for (let f = 0; f < frames; f++) {
    const mag = fftMag(pcm.subarray(f * hop, f * hop + N)).subarray(0, bins)
    cols.push(mag)
    for (const v of mag) { if (v > hi) hi = v; if (v < lo) lo = v }
  }
  lo = Math.max(lo, hi - 6)
  const img = new ImageData(frames, bins)
  for (let x = 0; x < frames; x++) {
    for (let y = 0; y < bins; y++) {
      const v = Math.max(0, Math.min(1, (cols[x][y] - lo) / (hi - lo)))
      const c = PALETTE[Math.round(v ** 1.4 * 255)]
      const p = ((bins - 1 - y) * frames + x) * 4
      img.data[p] = c[0]; img.data[p + 1] = c[1]; img.data[p + 2] = c[2]; img.data[p + 3] = 255
    }
  }
  const off = document.createElement('canvas')
  off.width = frames; off.height = bins
  off.getContext('2d').putImageData(img, 0, 0)
  specImage = { canvas: off, seconds: pcm.length / SR }
}

let cursor = -1
function drawSpectrogram() {
  const canvas = $('#spec')
  const ctx = fitCanvas(canvas)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (!specImage) return
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(specImage.canvas, 0, 0, canvas.width, canvas.height)
  const u = canvas.height / 100
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.font = `${Math.max(10, 7 * u)}px redhatmono, sans-serif`
  for (const khz of [3, 6, 9]) {
    const y = canvas.height * (1 - khz / 12)
    ctx.fillText(`${khz} kHz`, 5 * u, y + 2.5 * u)
  }
  // 3-second windows the network looks at
  ctx.strokeStyle = 'rgba(111,62,134,0.35)'
  ctx.lineWidth = Math.max(1, 0.4 * u)
  for (let s = 3; s < specImage.seconds; s += 3) {
    const x = (s / specImage.seconds) * canvas.width
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke()
  }
  if (cursor >= 0) {
    ctx.fillStyle = 'rgba(181,41,73,0.9)'
    ctx.fillRect((cursor / specImage.seconds) * canvas.width, 0, Math.max(2, 0.6 * u), canvas.height)
  }
}

// ------------------------------------------------------------------ playback + analysis
let audioCtx = null
let source = null
let playStart = 0
function play(pcm) {
  stopPlayback()
  audioCtx = audioCtx || new AudioContext()
  const buf = audioCtx.createBuffer(1, pcm.length, SR)
  buf.copyToChannel(pcm, 0)
  source = audioCtx.createBufferSource()
  source.buffer = buf
  source.connect(audioCtx.destination)
  source.start()
  playStart = audioCtx.currentTime
  const tick = () => {
    if (!source) return
    cursor = audioCtx.currentTime - playStart
    if (cursor > specImage.seconds) { cursor = -1; drawSpectrogram(); return }
    drawSpectrogram()
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
function stopPlayback() {
  try { source?.stop() } catch { /* already stopped */ }
  source = null
  cursor = -1
}

const setStatus = (text) => { $('#status').textContent = text }

async function analyse(clip) {
  stopMic()
  state.clip = clip
  document.querySelectorAll('#clips .fach-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.key === clip.key))
  setStatus(t('Lade Aufnahme …', 'Loading recording …'))
  try {
    const raw = clip.pcm || await clipPcm(clip)
    const pcm = withNoise(raw, Number($('#noise').value))
    state.pcm = pcm
    computeSpectrogram(pcm)
    drawSpectrogram()
    play(pcm)
    setStatus(t('BirdNET rechnet … (beim ersten Mal bis ≈ 30 s, danach schneller)', 'BirdNET is computing … (first run up to ≈ 30 s, faster afterwards)'))
    state.pooled = null
    $('#bars').replaceChildren()
    $('#note').textContent = '…'
    worker.postMessage({ message: 'predict', pcmAudio: pcm, overlapSec: 1.5, sensitivity: 1.0 })
  } catch (error) {
    setStatus(`${t('Fehler', 'Error')}: ${error.message}`)
  }
}

// ------------------------------------------------------------------ live microphone
async function startMic() {
  stopPlayback()
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    const ctx = new AudioContext({ sampleRate: SR })
    const src = ctx.createMediaStreamSource(stream)
    const proc = ctx.createScriptProcessor(4096, 1, 1)
    const ring = new Float32Array(3 * SR)
    let filled = 0
    proc.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0)
      ring.copyWithin(0, input.length)
      ring.set(input, ring.length - input.length)
      filled += input.length
    }
    src.connect(proc)
    proc.connect(ctx.destination)
    const timer = setInterval(() => {
      if (filled < SR) return
      const pcm = ring.slice()
      computeSpectrogram(pcm)
      drawSpectrogram()
      worker.postMessage({ message: 'predict', pcmAudio: pcm, overlapSec: 0, sensitivity: 1.0 })
    }, 1000)
    state.mic = { stream, ctx, timer }
    $('#mic').classList.add('fach-btn--danger')
    $('#mic').textContent = t('■ Mikrofon stoppen', '■ Stop microphone')
    document.querySelectorAll('#clips .fach-btn').forEach((b) => b.classList.remove('is-active'))
    setStatus(t('Live: alle 1 s werden die letzten 3 s ausgewertet (nichts wird gespeichert).', 'Live: every second the last 3 s are analysed (nothing is stored).'))
  } catch (error) {
    setStatus(`${t('Kein Mikrofon', 'No microphone')}: ${error.message}`)
  }
}
function stopMic() {
  if (!state.mic) return
  clearInterval(state.mic.timer)
  state.mic.stream.getTracks().forEach((tr) => tr.stop())
  state.mic.ctx.close()
  state.mic = null
  $('#mic').classList.remove('fach-btn--danger')
  $('#mic').textContent = t('🎙 Live-Mikrofon', '🎙 Live microphone')
}

// ------------------------------------------------------------------ results
function renderResults() {
  if (!state.pooled) return
  const th = Number($('#threshold').value)
  const geo = $('#geo').checked && state.geoReady
  const list = state.pooled
    .map((p) => ({ ...p, allowed: !geo || p.geoscore >= GEO_MIN }))
    .sort((a, b) => (b.allowed - a.allowed) || (b.confidence - a.confidence))
    .slice(0, 8)
  renderBars($('#bars'), list.map((p) => ({
    name: p.commonNameI18n,
    sub: p.scientificName,
    value: Math.max(0, p.confidence),
    dim: p.confidence < th || !p.allowed
  })))
  const above = state.pooled.filter((p) => p.confidence >= th && (!geo || p.geoscore >= GEO_MIN))
  $('#nAbove').textContent = String(above.length)
  $('#nWin').textContent = String(state.windows || '–')
  let note
  if (!above.length) note = t('Keine Art erreicht die Schwelle: Das Modell ist sich nicht sicher genug – lieber nichts sagen als raten?', 'No species reaches the threshold: the model is not sure enough – better say nothing than guess?')
  else if (th < 0.15 || above.length > 2) note = t(`${above.length} Arten über der Schwelle – bei niedriger Schwelle kommen falsch-positive dazu.`, `${above.length} species above the threshold – a low threshold adds false positives.`)
  else if (th >= 0.5) note = t('Hohe Schwelle: wenige, sichere Treffer – aber leise oder überlagerte Stimmen gehen verloren.', 'High threshold: few, confident hits – but quiet or overlapping voices get lost.')
  else note = t('Mittlere Schwelle: Schieben Sie den Regler – nach unten kommen unsichere (oft falsche) Arten dazu, nach oben verschwinden auch richtige.', 'Medium threshold: move the slider – lower adds uncertain (often wrong) species, higher also removes correct ones.')
  if (geo) note += t(' Standortfilter aktiv: Arten, die in Heidelberg im gewählten Monat unwahrscheinlich sind, werden ausgegraut (Vorwissen als „Prior“).', ' Location filter on: species unlikely in Heidelberg in the chosen month are greyed out (prior knowledge).')
  $('#note').textContent = note
}

function updateGeo() {
  $('#thVal').textContent = pct(Number($('#threshold').value))
  if ($('#geo').checked) {
    const month = Number($('#month').value)
    worker.postMessage({ message: 'area-scores', ...HEIDELBERG, week: month * 4 + 2 })
  } else {
    renderResults()
  }
}

// ------------------------------------------------------------------ setup
function buildUi() {
  const clips = $('#clips')
  for (const clip of CLIPS) {
    clips.append(el('button', { type: 'button', class: 'fach-btn', 'data-key': clip.key, text: t(clip.de, clip.en), onclick: () => analyse(clip) }))
  }
  $('#credit').append(
    t('Aufnahmen: ', 'Recordings: '),
    ...CLIPS.filter((c) => c.url).flatMap((c, i) => [i ? ' · ' : '', el('a', { href: c.url, target: '_blank', rel: 'noopener', text: t(c.de, c.en) }), ` (${c.credit})`]),
    t(' via xeno-canto / Wikimedia Commons, CC BY-SA 4.0. Modell: BirdNET (K. Lisa Yang Center, TU Chemnitz), CC BY-SA 4.0.', ' via xeno-canto / Wikimedia Commons, CC BY-SA 4.0. Model: BirdNET (K. Lisa Yang Center, TU Chemnitz), CC BY-SA 4.0.')
  )
  const month = $('#month')
  MONTHS.forEach((m, i) => month.append(el('option', { value: i, text: m })))
  month.value = String(4) // May
  $('#noise').addEventListener('input', () => { $('#noiseVal').textContent = pct(Number($('#noise').value)) })
  $('#noise').addEventListener('change', () => state.clip && analyse(state.clip))
  $('#threshold').addEventListener('input', () => { $('#thVal').textContent = pct(Number($('#threshold').value)); renderResults() })
  $('#geo').addEventListener('change', updateGeo)
  month.addEventListener('change', updateGeo)
  $('#mic').addEventListener('click', () => (state.mic ? stopMic() : startMic()))
  $('#file').addEventListener('change', async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const ctx = new OfflineAudioContext(1, 1, SR)
    const audio = await ctx.decodeAudioData(await file.arrayBuffer())
    analyse({ key: 'file', pcm: await resample(audio) })
  })
  new ResizeObserver(drawSpectrogram).observe($('#spec'))
  // the area model reports back with 'area-scores'; re-render then
  const original = onWorkerMessage
  worker.onmessage = (msg) => { original(msg); if (msg.data.message === 'area-scores') renderResults() }
}

await gate($('#gate'), {
  title: t('Wer singt da? – BirdNET', 'Who is singing? – BirdNET'),
  text: t('Ein neuronales Netz (BirdNET, ≈ 6 500 Arten) erkennt Vogelstimmen am Spektrogramm. Alles läuft im Browser – keine Audiodaten verlassen das Gerät.', 'A neural network (BirdNET, ≈ 6,500 species) recognises bird songs from the spectrogram. Everything runs in the browser – no audio leaves the device.'),
  mb: 59,
  load: (progress) => startWorker(progress)
})
$('#gate').remove()
$('#app').classList.remove('sa-hidden')
buildUi()
analyse(CLIPS[0])
