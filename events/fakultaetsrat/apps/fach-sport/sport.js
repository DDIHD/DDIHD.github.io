/**
 * Sport demo: MediaPipe Pose Landmarker (lite, VIDEO mode) → 33 keypoints → engineered features
 * (knee angle, hip angle, trunk lean, normalised hip height) → (A) hysteresis rule, (B) distance-weighted
 * kNN (k = 5). B's examples are frames the rule labels ("Beispiele übernehmen"; each one flies from the
 * angle curve into panel B), and the model only predicts after "Modell trainieren". Its p(unten) colours
 * the prediction card green ↔ red. Sources: a squat demonstration video from Wikimedia Commons
 * (FitnessScape, CC BY 3.0), a front-view screen recording of a YouTube Short (squatfront.mp4, licence unclear), own file, camera.
 * "▶ Demo" runs a guided tour (TOUR): a tooltip with remarks walks through a fixed order of steps.
 */
import { $, fitCanvas, fmt, forwardKeys, gate, t, token, translate } from '../fach-common/fach.js'

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21'
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const VIDEO_URL = 'https://upload.wikimedia.org/wikipedia/commons/5/5c/Squat_-_exercise_demonstration_video.webm'
const VIDEO_PAGE = 'https://commons.wikimedia.org/wiki/File:Squat_-_exercise_demonstration_video.webm'
const FRONT_URL = './squatfront.mp4' // screen recording of a YouTube Short (@sharonlamb4290), front view: the knee angle is foreshortened here
const K = 5
const HISTORY = 300 // frames in the angle plot
const EDGES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]

translate()
forwardKeys()
$('#credit').innerHTML = `${t('Beispielvideo', 'Example video')}: <a href="${VIDEO_PAGE}" target="_blank" rel="noopener">FitnessScape</a>, CC BY 3.0 · ${t('Frontal: YouTube-Short „Correct Squat Front View“ (@sharonlamb4290)', 'Front view: YouTube Short “Correct Squat Front View” (@sharonlamb4290)')} · MediaPipe Pose Landmarker (Apache-2.0)`

let landmarker = null
let stream = null
let lastTs = -1
const angles = []
const marks = [] // parallel to `angles`: 'up' | 'down' where that frame became a training example
const examples = [] // { f: [..], label: 'up' | 'down' } – collected, not yet necessarily trained on
let model = null // snapshot of `examples` taken by "Modell trainieren" (kNN = remembering the examples)
let pDown = 0.5 // smoothed p(unten) of the model, drives the card colour
const rule = { state: 'up', reps: 0 }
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

const count = (list, label) => list.filter((e) => e.label === label).length
/** p(unten) from the K nearest trained examples, weighted by 1 / distance (smooth instead of 0/⅓/⅔/1). */
function predictDown(vec) {
  if (!model) return null
  const nearest = model.map((e) => ({ e, d: Math.hypot(...e.f.map((v, i) => v - vec[i])) })).sort((a, b) => a.d - b.d).slice(0, K)
  let wDown = 0, wAll = 0
  for (const { e, d } of nearest) { const w = 1 / (d + 0.02); wAll += w; if (e.label === 'down') wDown += w }
  return wDown / wAll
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
  marks.push(null)
  if (angles.length > HISTORY) { angles.shift(); marks.shift() }
  const down = Number($('#down').value)
  const up = Number($('#up').value)
  if (rule.state === 'up' && smooth < down) rule.state = 'down'
  else if (rule.state === 'down' && smooth > up) { rule.state = 'up'; rule.reps++ }
  const p = predictDown(vector)
  if (p !== null) pDown = 0.65 * pDown + 0.35 * p
  render(smooth, vector)
}

function render(smooth, vector) {
  $('#angle').textContent = `${fmt(smooth, 0)}°`
  $('#repsRule').textContent = String(rule.reps)
  $('#stateRule').textContent = rule.state === 'down' ? t('Zustand: unten', 'state: down') : t('Zustand: oben', 'state: up')
  renderPrediction()
  const trunkLean = vector[2] * 90
  let note = t('Seitliche Kamera: Der 2D-Kniewinkel stimmt gut. Frontal verkürzt die Projektion den Winkel – die feste Regel zählt dann falsch.', 'Side view: the 2-D knee angle is accurate. From the front the projection distorts it – the fixed rule then miscounts.')
  if (rule.state === 'down' && trunkLean > 45) note = t(`Technik-Hinweis: Oberkörper ${fmt(trunkLean, 0)}° vorgeneigt.`, `Technique hint: trunk leaning ${fmt(trunkLean, 0)}° forward.`)
  $('#note').textContent = note
  drawPlot()
}

function renderPrediction() {
  const card = $('#pred')
  card.classList.toggle('is-untrained', !model)
  if (!model) {
    $('#predLabel').textContent = examples.length ? t('noch nicht trainiert', 'not trained yet') : t('erst Beispiele sammeln', 'collect examples first')
    $('#predSub').textContent = ''
    return
  }
  card.style.setProperty('--p', pDown.toFixed(3))
  const down = pDown >= 0.5
  $('#predLabel').textContent = down ? t('unten', 'down') : t('oben', 'up')
  $('#predSub').textContent = `${t('Sicherheit', 'confidence')} ${fmt((down ? pDown : 1 - pDown) * 100, 0)} %`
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
  const left = 6 * u, right = W - 1 * u, top = 2 * u, bottom = H - 1.5 * u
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
  // frames taken as training examples
  marks.forEach((m, i) => {
    if (!m) return
    ctx.fillStyle = m === 'down' ? 'rgb(200,60,80)' : 'rgb(60,160,90)'
    ctx.beginPath(); ctx.arc(sx(i + off), sy(angles[i]), 0.9 * u, 0, Math.PI * 2); ctx.fill()
  })
  plotPoint = (i) => ({ x: sx(i + off) / W, y: sy(angles[i]) / H })
}
/** Position of frame i of `angles` on the plot as a 0–1 fraction of the canvas (set by drawPlot). */
let plotPoint = null

// ------------------------------------------------------------------ sources + labelling
function stopCam() {
  stream?.getTracks().forEach((tr) => tr.stop())
  stream = null
}
function resetCounts() {
  rule.state = 'up'; rule.reps = 0
  angles.length = 0
  marks.length = 0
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
    video.src = kind === 'file' ? URL.createObjectURL(file) : kind === 'front' ? FRONT_URL : VIDEO_URL
  }
  await video.play().catch(() => {})
}

function addExample(label) {
  if (!lastFeatures) return
  examples.push({ f: lastFeatures.slice(), label })
  marks[marks.length - 1] = label
  flyToPanel(label)
  updateTrainButton()
}

/** Counters in panel B; `landed` holds what has already arrived there (the rest is still flying). */
const landed = { up: 0, down: 0 }
function updateCounters() {
  $('#exUp').textContent = `${t('oben', 'up')}: ${landed.up}`
  $('#exDown').textContent = `${t('unten', 'down')}: ${landed.down}`
}
function updateTrainButton() {
  const button = $('#train')
  const ready = count(examples, 'up') > 0 && count(examples, 'down') > 0
  const stale = !!model && model.length !== examples.length
  button.disabled = !ready
  button.classList.toggle('is-stale', stale)
  button.textContent = !model || !ready ? t('Modell trainieren', 'Train model')
    : stale ? t('Neu trainieren (neue Beispiele)', 'Retrain (new examples)')
      : t(`Trainiert mit ${model.length} Beispielen`, `Trained on ${model.length} examples`)
}

/** A small "oben"/"unten" tag flies from the newest point of the angle curve to its counter in panel B. */
function flyToPanel(label) {
  const stage = $('#stage')
  const target = $(label === 'down' ? '#exDown' : '#exUp')
  const plot = $('#plot')
  const done = () => { landed[label]++; updateCounters(); target.classList.add('is-hit'); setTimeout(() => target.classList.remove('is-hit'), 150) }
  if (!plotPoint || !angles.length) { done(); return }
  const s = stage.getBoundingClientRect(), pr = plot.getBoundingClientRect(), tr = target.getBoundingClientRect()
  const p = plotPoint(angles.length - 1)
  const x0 = pr.left + p.x * pr.width - s.left, y0 = pr.top + p.y * pr.height - s.top
  const x1 = tr.left + tr.width / 2 - s.left, y1 = tr.top + tr.height / 2 - s.top
  const tag = document.createElement('div')
  tag.className = `sp-fly sp-fly--${label}`
  tag.textContent = label === 'down' ? t('unten', 'down') : t('oben', 'up')
  tag.style.left = `${x0}px`; tag.style.top = `${y0}px`
  stage.append(tag)
  const dx = x1 - x0, dy = y1 - y0
  const lift = Math.min(0, dy) - 0.08 * s.height // arc upwards on the way
  tag.animate([
    { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0.4 },
    { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${lift}px)) scale(1.15)`, opacity: 1, offset: 0.45 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.7)`, opacity: 0.9 }
  ], { duration: 900, easing: 'cubic-bezier(0.45, 0, 0.3, 1)' }).finished.then(() => { tag.remove(); done() })
}

function train() {
  model = examples.map((e) => ({ f: e.f, label: e.label }))
  pDown = 0.5
  updateTrainButton()
  renderPrediction()
}
/** Collects 20 frames per class from the running video, labelled by the current rule. Resolves when done. */
let collecting = null
function autoLabel() {
  if (collecting) return collecting
  const button = $('#autoLabel')
  button.disabled = true
  const taken = { up: 0, down: 0 }
  collecting = new Promise((resolve) => {
    const finish = () => { clearInterval(timer); clearTimeout(timeout); button.disabled = false; collecting = null; setTimeout(resolve, 950) } // 950 ms: last tags land
    const timer = setInterval(() => {
      if (lastFeatures && recent.length) {
        const a = median(recent)
        const label = a < Number($('#down').value) ? 'down' : a > Number($('#up').value) ? 'up' : null
        if (label && taken[label] < 20) { addExample(label); taken[label]++ }
      }
      if (taken.up >= 20 && taken.down >= 20) finish()
    }, 120)
    const timeout = setTimeout(finish, 30000)
  })
  return collecting
}

// ------------------------------------------------------------------ guided demo ("▶ Demo")
// Fixed order of steps for presenting: each step points at one control and may act on enter;
// `also`: further elements highlighted together with the target. "Weiter" moves on, the last one presses
// "Modell trainieren".
const TOUR = [
  { target: '#videoBox', enter: () => useSource('example'),
    text: t('Das Bilderkennungsmodell extrahiert Merkmale und gibt die Position der Merkmale weiter. Es ist üblich, dass mehrere Modelle (für verschiedene Funktionen, wie zum Beispiel Extrahieren und Klassifizieren) miteinander verkettet werden. So können externe/publizierte Modelle wiederverwendet werden.', 'The image recognition model extracts features and passes on their positions. It is common to chain several models (for different functions, e.g. extracting and classifying). This way, external/published models can be reused.') },
  { target: '#srcFront',
    text: t('Häufig sind Modelle, welche Merkmale extrahieren, nicht selbst erstellt oder trainiert. Evaluation ist daher wichtig!', 'Feature-extracting models are often not built or trained by ourselves. Evaluation is therefore important!') },
  { target: '#videoBox', enter: () => useSource('front'),
    text: t('Wird dieser Fall korrekt abgedeckt? Kann der Kniewinkel erkannt werden?', 'Is this case covered correctly? Can the knee angle be recognised?') },
  { target: '.sp-plot', also: ['#panelA'], enter: () => useSource('example'),
    text: t('Durch die links definierten Schwellenwerte/Regeln kann der Output des Bilderkennungsmodells auch händisch verarbeitet werden.', 'With the thresholds/rules defined on the left, the output of the image recognition model can also be processed by hand.') },
  { target: '#autoLabel',
    text: t('Um ein Modell zu trainieren, benötigt man gelabelte, also vorgegebene Daten. Diese können menschlich annotiert oder zumindest überprüft sein. Klick auf „Weiter“, um aus dem laufenden Video Daten für die Positionen „oben“ und „unten“ zu sammeln.', 'Training a model needs labelled, i.e. given data. It can be annotated or at least checked by humans. Click “Next” to collect data for the positions “up” and “down” from the running video.') },
  { target: '#train', enter: () => autoLabel(), next: t('Trainieren', 'Train'),
    text: t('Modell auf Grundlage der gesammelten Daten anlernen, nicht mehr unter Verwendung der Regeln.', 'Train the model on the collected data – no longer using the rules.') }
]
const tour = { step: -1, box: null }

function tourBox() {
  if (tour.box) return tour.box
  const box = document.createElement('div')
  box.className = 'sp-tour'
  box.hidden = true
  box.innerHTML = `<span class="sp-tour-arrow"></span><p class="sp-tour-text"></p>
    <div class="sp-tour-foot"><span class="sp-tour-step"></span><span>
      <button type="button" class="sp-tour-close" title="${t('Demo beenden', 'End demo')}">×</button>
      <button type="button" class="fach-btn fach-btn--primary sp-tour-next"></button></span></div>`
  box.querySelector('.sp-tour-next').addEventListener('click', () => tourGo(tour.step + 1))
  box.querySelector('.sp-tour-close').addEventListener('click', tourEnd)
  $('#stage').append(box)
  tour.box = box
  return box
}

function tourEnd() {
  tour.step = -1
  document.querySelectorAll('.sp-tour-target').forEach((n) => n.classList.remove('sp-tour-target'))
  if (tour.box) tour.box.hidden = true
}

async function tourGo(i) {
  if (i >= TOUR.length) {
    // last "Weiter": tooltip goes away, collection finishes, then "Modell trainieren" is pressed
    tourEnd()
    await collecting
    $('#train').click()
    return
  }
  tour.step = i
  const step = TOUR[i]
  step.enter?.()
  const box = tourBox()
  document.querySelectorAll('.sp-tour-target').forEach((n) => n.classList.remove('sp-tour-target'))
  for (const sel of [step.target, ...(step.also || [])]) $(sel).classList.add('sp-tour-target')
  box.querySelector('.sp-tour-text').textContent = step.text
  box.querySelector('.sp-tour-step').textContent = `${i + 1} / ${TOUR.length}`
  box.querySelector('.sp-tour-next').textContent = step.next || t('Weiter →', 'Next →')
  box.hidden = false
  placeTour()
}

/** Puts the tooltip beside its target (right, left, below or above – whichever fits in the stage). */
function placeTour() {
  const box = tour.box
  if (!box || box.hidden || tour.step < 0) return
  const stage = $('#stage').getBoundingClientRect()
  const r = $(TOUR[tour.step].target).getBoundingClientRect()
  const a = { left: r.left - stage.left, top: r.top - stage.top, right: r.right - stage.left, bottom: r.bottom - stage.top }
  const w = box.offsetWidth, h = box.offsetHeight, gap = stage.width * 0.012
  const clampX = (x) => Math.max(gap, Math.min(stage.width - w - gap, x))
  const clampY = (y) => Math.max(gap, Math.min(stage.height - h - gap, y))
  const midY = clampY((a.top + a.bottom) / 2 - h / 2), midX = clampX((a.left + a.right) / 2 - w / 2)
  let side, x, y
  if (a.right + gap + w <= stage.width - gap) { side = 'right'; x = a.right + gap; y = midY }
  else if (a.left - gap - w >= gap) { side = 'left'; x = a.left - gap - w; y = midY }
  else if (a.bottom + gap + h <= stage.height - gap) { side = 'below'; x = midX; y = a.bottom + gap }
  else { side = 'above'; x = midX; y = a.top - gap - h }
  box.dataset.side = side
  box.style.left = `${x}px`
  box.style.top = `${y}px`
}

/** Start: fresh state (no examples, no model, counters at 0), then step 1. */
function tourStart() {
  $('#reset').click()
  tourGo(0)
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
$('#srcFront').addEventListener('click', () => useSource('front'))
$('#srcCam').addEventListener('click', () => useSource('cam'))
$('#file').addEventListener('change', (e) => e.target.files[0] && useSource('file', e.target.files[0]))
$('#autoLabel').addEventListener('click', autoLabel)
$('#train').addEventListener('click', train)
$('#tour').addEventListener('click', tourStart)
window.addEventListener('resize', placeTour)
$('#reset').addEventListener('click', () => {
  examples.length = 0; model = null; landed.up = 0; landed.down = 0
  resetCounts(); updateCounters(); updateTrainButton(); renderPrediction()
})
window.addEventListener('pagehide', stopCam)
syncThresholds()
updateCounters()
updateTrainButton()
renderPrediction()
useSource('example')
requestAnimationFrame(onFrame)
