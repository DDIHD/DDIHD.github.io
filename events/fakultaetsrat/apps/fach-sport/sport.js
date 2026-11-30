/**
 * Sport demo: MediaPipe Pose Landmarker (lite, VIDEO mode) → 33 keypoints → engineered features
 * (knee angle, hip angle, trunk lean, normalised hip height) → (A) hysteresis rule, (B) kNN (k = 3)
 * trained on frames the presenter labels live. Default source: a squat demonstration video from
 * Wikimedia Commons (FitnessScape, CC BY 3.0).
 */
import { $, fitCanvas, fmt, forwardKeys, gate, t, token, translate } from '../fach-common/fach.js'

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21'
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const VIDEO_URL = 'https://upload.wikimedia.org/wikipedia/commons/5/5c/Squat_-_exercise_demonstration_video.webm'
const VIDEO_PAGE = 'https://commons.wikimedia.org/wiki/File:Squat_-_exercise_demonstration_video.webm'
const HISTORY = 300 // frames in the angle plot
const EDGES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]

translate()
forwardKeys()
$('#credit').innerHTML = `${t('Beispielvideo', 'Example video')}: <a href="${VIDEO_PAGE}" target="_blank" rel="noopener">FitnessScape</a>, CC BY 3.0 · MediaPipe Pose Landmarker (Apache-2.0)`

let landmarker = null
let stream = null
let lastTs = -1
const angles = []
const examples = [] // { f: [..], label: 'up' | 'down' }
const rule = { state: 'up', reps: 0 }
const knn = { state: 'up', reps: 0, label: null, conf: 0 }
let lastFeatures = null
const recent = []

// ------------------------------------------------------------------ features
const sub = (a, b) => [a.x - b.x, a.y - b.y]
function angle(a, b, c) {
  const v1 = sub(a, b), v2 = sub(c, b)
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1)
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
}
function features(lm) {
  // use the body side the camera sees better
  const vis = (i) => lm[i].visibility ?? 1
  const left = vis(23) + vis(25) + vis(27) >= vis(24) + vis(26) + vis(28)
  const [sh, hip, knee, ankle] = left ? [11, 23, 25, 27] : [12, 24, 26, 28]
  const kneeAngle = angle(lm[hip], lm[knee], lm[ankle])
  const hipAngle = angle(lm[sh], lm[hip], lm[knee])
  const trunk = (Math.atan2(Math.abs(lm[sh].x - lm[hip].x), Math.abs(lm[hip].y - lm[sh].y)) * 180) / Math.PI
  const span = Math.abs(lm[ankle].y - lm[sh].y) || 1
  const hipHeight = (lm[ankle].y - lm[hip].y) / span
  return { kneeAngle, vector: [kneeAngle / 180, hipAngle / 180, trunk / 90, hipHeight] }
}
const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)]

function classify(vec) {
  const ups = examples.filter((e) => e.label === 'up').length
  const downs = examples.length - ups
  if (!ups || !downs) return null
  const nearest = examples.map((e) => ({ e, d: Math.hypot(...e.f.map((v, i) => v - vec[i])) })).sort((a, b) => a.d - b.d).slice(0, 3)
  const nDown = nearest.filter((n) => n.e.label === 'down').length
  return { label: nDown >= 2 ? 'down' : 'up', conf: Math.max(nDown, 3 - nDown) / 3 }
}

// ------------------------------------------------------------------ loop
function onFrame() {
  const video = $('#video')
  if (landmarker && video.readyState >= 2 && !video.paused) {
    let ts = performance.now()
    if (ts <= lastTs) ts = lastTs + 1
    lastTs = ts
    const res = landmarker.detectForVideo(video, ts)
    const lm = res.landmarks?.[0]
    drawOverlay(lm)
    if (lm) update(lm)
  }
  requestAnimationFrame(onFrame)
}

function update(lm) {
  const { kneeAngle, vector } = features(lm)
  recent.push(kneeAngle)
  if (recent.length > 5) recent.shift()
  const smooth = median(recent)
  lastFeatures = vector
  angles.push(smooth)
  if (angles.length > HISTORY) angles.shift()
  const down = Number($('#down').value)
  const up = Number($('#up').value)
  if (rule.state === 'up' && smooth < down) rule.state = 'down'
  else if (rule.state === 'down' && smooth > up) { rule.state = 'up'; rule.reps++ }
  const k = classify(vector)
  if (k) {
    knn.label = k.label; knn.conf = k.conf
    if (knn.state === 'up' && k.label === 'down') knn.state = 'down'
    else if (knn.state === 'down' && k.label === 'up') { knn.state = 'up'; knn.reps++ }
  }
  render(smooth, vector)
}

function render(smooth, vector) {
  $('#angle').textContent = `${fmt(smooth, 0)}°`
  $('#repsRule').textContent = String(rule.reps)
  $('#stateRule').textContent = rule.state === 'down' ? t('Zustand: unten', 'state: down') : t('Zustand: oben', 'state: up')
  $('#repsKnn').textContent = examples.length ? String(knn.reps) : '–'
  $('#stateKnn').textContent = knn.label ? `${knn.label === 'down' ? t('unten', 'down') : t('oben', 'up')} (${fmt(knn.conf * 100, 0)} %)` : t('erst Beispiele geben', 'add examples first')
  const trunkLean = vector[2] * 90
  let note = t('Seitliche Kamera: Der 2D-Kniewinkel stimmt gut. Frontal verkürzt die Projektion den Winkel – die feste Regel zählt dann falsch.', 'Side view: the 2-D knee angle is accurate. From the front the projection distorts it – the fixed rule then miscounts.')
  if (rule.state === 'down' && trunkLean > 45) note = t(`Technik-Hinweis: Oberkörper ${fmt(trunkLean, 0)}° vorgeneigt.`, `Technique hint: trunk leaning ${fmt(trunkLean, 0)}° forward.`)
  $('#note').textContent = note
  drawPlot()
}

function drawOverlay(lm) {
  const canvas = $('#overlay')
  const video = $('#video')
  const ctx = fitCanvas(canvas)
  const W = canvas.width, H = canvas.height
  ctx.clearRect(0, 0, W, H)
  if (!lm || !video.videoWidth) return
  // the video is letterboxed with object-fit: contain → map normalised coords into the shown box
  const s = Math.min(W / video.videoWidth, H / video.videoHeight)
  const vw = video.videoWidth * s, vh = video.videoHeight * s
  const ox = (W - vw) / 2, oy = (H - vh) / 2
  const P = (p) => [ox + p.x * vw, oy + p.y * vh]
  const u = Math.min(W, H) / 100
  ctx.lineWidth = 0.8 * u
  ctx.strokeStyle = 'rgba(211,131,248,0.95)'
  for (const [a, b] of EDGES) { ctx.beginPath(); ctx.moveTo(...P(lm[a])); ctx.lineTo(...P(lm[b])); ctx.stroke() }
  ctx.fillStyle = token('--color-primary')
  for (const i of [11, 12, 23, 24, 25, 26, 27, 28]) { ctx.beginPath(); ctx.arc(...P(lm[i]), 1.2 * u, 0, Math.PI * 2); ctx.fill() }
}

function drawPlot() {
  const canvas = $('#plot')
  const ctx = fitCanvas(canvas)
  const W = canvas.width, H = canvas.height
  ctx.clearRect(0, 0, W, H)
  const u = Math.min(W, H * 1.6) / 100
  const left = 6 * u, right = W - 1 * u, top = 1 * u, bottom = H - 1.5 * u
  const sy = (a) => bottom - ((a - 40) / 140) * (bottom - top)
  const sx = (i) => left + (i / (HISTORY - 1)) * (right - left)
  ctx.font = `${2.4 * u}px redhatmono, sans-serif`
  ctx.fillStyle = token('--color-text-soft')
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
  ctx.strokeStyle = token('--color-border-soft')
  ctx.lineWidth = Math.max(1, 0.15 * u)
  for (const a of [60, 90, 120, 150, 180]) { ctx.beginPath(); ctx.moveTo(left, sy(a)); ctx.lineTo(right, sy(a)); ctx.stroke(); ctx.fillText(`${a}°`, left - 0.8 * u, sy(a)) }
  ctx.setLineDash([1.2 * u, 0.8 * u])
  ctx.lineWidth = 0.35 * u
  ctx.strokeStyle = 'rgba(200,60,80,0.9)'
  ctx.beginPath(); ctx.moveTo(left, sy(Number($('#down').value))); ctx.lineTo(right, sy(Number($('#down').value))); ctx.stroke()
  ctx.strokeStyle = 'rgba(70,170,95,0.9)'
  ctx.beginPath(); ctx.moveTo(left, sy(Number($('#up').value))); ctx.lineTo(right, sy(Number($('#up').value))); ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = token('--color-primary')
  ctx.lineWidth = 0.5 * u
  ctx.beginPath()
  const off = HISTORY - angles.length
  angles.forEach((a, i) => (i ? ctx.lineTo(sx(i + off), sy(a)) : ctx.moveTo(sx(i + off), sy(a))))
  ctx.stroke()
}

// ------------------------------------------------------------------ sources + labelling
function stopCam() {
  stream?.getTracks().forEach((tr) => tr.stop())
  stream = null
}
function resetCounts() {
  rule.state = 'up'; rule.reps = 0
  knn.state = 'up'; knn.reps = 0; knn.label = null
  angles.length = 0
}
async function useSource(kind, file) {
  const video = $('#video')
  stopCam()
  video.srcObject = null
  resetCounts()
  if (kind === 'cam') {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false })
      video.srcObject = stream
      video.style.transform = 'scaleX(-1)'
      $('#overlay').style.transform = 'scaleX(-1)'
    } catch (error) {
      $('#note').textContent = `${t('Keine Kamera', 'No camera')}: ${error.message}`
      return
    }
  } else {
    video.style.transform = ''
    $('#overlay').style.transform = ''
    video.src = kind === 'file' ? URL.createObjectURL(file) : VIDEO_URL
  }
  await video.play().catch(() => {})
}

function addExample(label) {
  if (!lastFeatures) return
  examples.push({ f: lastFeatures.slice(), label })
  updateLabelButtons()
}
function updateLabelButtons() {
  const n = (l) => examples.filter((e) => e.label === l).length
  $('#labUp').textContent = `${t('= oben', '= up')} (${n('up')})`
  $('#labDown').textContent = `${t('= unten', '= down')} (${n('down')})`
}
/** Collects 20 frames per class from the running video, labelled by the current rule (quick demo). */
function autoLabel() {
  const button = $('#autoLabel')
  button.disabled = true
  let taken = { up: 0, down: 0 }
  const timer = setInterval(() => {
    if (lastFeatures && recent.length) {
      const a = median(recent)
      const label = a < Number($('#down').value) ? 'down' : a > Number($('#up').value) ? 'up' : null
      if (label && taken[label] < 20) { addExample(label); taken[label]++ }
    }
    if (taken.up >= 20 && taken.down >= 20) { clearInterval(timer); button.disabled = false }
  }, 120)
  setTimeout(() => { clearInterval(timer); button.disabled = false }, 30000)
}

// ------------------------------------------------------------------ setup
await gate($('#gate'), {
  title: t('Kniebeugen zählen: Regel vs. Lernen', 'Counting squats: rule vs. learning'),
  text: t('Ein vortrainiertes Modell (MediaPipe Pose) findet 33 Körperpunkte. Daraus berechnen wir Gelenkwinkel – und zählen per fester Regel oder mit einem Verfahren, das aus Beispielen lernt.', 'A pre-trained model (MediaPipe Pose) finds 33 body keypoints. From them we compute joint angles – and count with a fixed rule or with a method that learns from examples.'),
  mb: 16,
  load: async (progress) => {
    progress(0.05, 'MediaPipe Tasks Vision …')
    const { FilesetResolver, PoseLandmarker } = await import(/* @vite-ignore */ `${MP}/vision_bundle.mjs`)
    progress(0.2, t('WebAssembly-Laufzeit (≈ 9,6 MB) …', 'WebAssembly runtime (≈ 9.6 MB) …'))
    const fileset = await FilesetResolver.forVisionTasks(`${MP}/wasm`)
    progress(0.6, t('Pose-Modell (≈ 5,8 MB) …', 'Pose model (≈ 5.8 MB) …'))
    const options = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 })
    try {
      landmarker = await PoseLandmarker.createFromOptions(fileset, options('GPU'))
    } catch {
      landmarker = await PoseLandmarker.createFromOptions(fileset, options('CPU'))
    }
  }
})
$('#gate').remove()
$('#app').classList.remove('sa-hidden')
const syncThresholds = () => { $('#downVal').textContent = `${$('#down').value}°`; $('#upVal').textContent = `${$('#up').value}°`; drawPlot() }
$('#down').addEventListener('input', syncThresholds)
$('#up').addEventListener('input', syncThresholds)
$('#srcExample').addEventListener('click', () => useSource('example'))
$('#srcCam').addEventListener('click', () => useSource('cam'))
$('#file').addEventListener('change', (e) => e.target.files[0] && useSource('file', e.target.files[0]))
$('#labUp').addEventListener('click', () => addExample('up'))
$('#labDown').addEventListener('click', () => addExample('down'))
$('#autoLabel').addEventListener('click', autoLabel)
$('#reset').addEventListener('click', () => { examples.length = 0; resetCounts(); updateLabelButtons() })
window.addEventListener('pagehide', stopCam)
syncThresholds()
updateLabelButtons()
useSource('example')
requestAnimationFrame(onFrame)
