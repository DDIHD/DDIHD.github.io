/**
 * Politik demo. Data: threite/Bundestag-v2 (CC0, Bundestag speeches with party label, via the
 * Hugging Face datasets server; full-text search per topic, fallback: random pages + keyword filter).
 * Model: Xenova/multilingual-e5-small (MIT, q8 ≈ 118 MB). Everything runs in the browser.
 */
import { $, el, fitCanvas, fmt, forwardKeys, gate, mulberry32, pct, renderBars, t, token, translate } from '../fach-common/fach.js'
import { loadPipeline } from './transformers.js'

const DATASET = 'https://datasets-server.huggingface.co'
const DS = 'dataset=threite/Bundestag-v2&config=default&split=test'
const TEST_ROWS = 53114
const PER_TOPIC = 30
const TOPICS = [
  { key: 'klima', de: 'Klima', en: 'Climate', query: 'Klimaschutz', re: /Klimaschutz|Klimawandel|Klimaziel|Erderwärmung|CO2/i, color: 'rgba(70,170,95,0.9)' },
  { key: 'migration', de: 'Migration', en: 'Migration', query: 'Flüchtlinge Asyl', re: /Flüchtling|Migration|Asyl|Zuwanderung|Geflüchtete/i, color: 'rgba(230,150,40,0.9)' },
  { key: 'rente', de: 'Rente', en: 'Pensions', query: 'Rente', re: /Rente|Renten|Altersvorsorge|Rentner/i, color: 'rgba(40,170,190,0.9)' },
  { key: 'digital', de: 'Digitalisierung', en: 'Digitalisation', query: 'Digitalisierung', re: /Digitalisierung|Breitband|Internet|digitale/i, color: 'rgba(170,90,220,0.9)' }
]
const PARTY_COLORS = {
  'CDU/CSU': 'rgba(40,40,40,0.85)', SPD: 'rgba(220,40,40,0.85)', GRUENE: 'rgba(60,160,60,0.85)', FDP: 'rgba(225,185,0,0.9)',
  'PDS/LINKE': 'rgba(190,40,120,0.85)', AfD: 'rgba(0,150,220,0.85)', '': 'rgba(150,150,150,0.7)'
}

translate()
forwardKeys()
$('#query').value = t('Wir müssen die Grenzen besser schützen.', 'We must protect the borders better.')
$('#credit').textContent = t('Daten: Bundestag-v2 (ParlSpeech-Reden, CC0) · Modell: multilingual-e5-small (MIT) · Transformers.js (Apache-2.0). Nähe im Embedding-Raum ≠ politische Position.', 'Data: Bundestag-v2 (ParlSpeech speeches, CC0) · model: multilingual-e5-small (MIT) · Transformers.js (Apache-2.0). Closeness in embedding space ≠ political position.')

let extractor = null
let docs = [] // { text, party, topic, vec, x, y }
let pca = null
let colorBy = 'topic'
let star = null
let hoverIdx = -1

// ------------------------------------------------------------------ data
function excerpt(text, re) {
  const m = re.exec(text)
  if (!m) return null
  const start = Math.max(0, text.lastIndexOf('. ', Math.max(0, m.index - 160)) + 2)
  let end = text.indexOf('. ', m.index + 200)
  if (end < 0) end = Math.min(text.length, m.index + 320)
  return text.slice(start, Math.min(end + 1, start + 420)).trim()
}

async function getJson(url, timeoutMs = 20000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function fetchSpeeches(progress) {
  const byTopic = new Map(TOPICS.map((tp) => [tp.key, []]))
  const add = (row) => {
    const topic = TOPICS.find((tp) => tp.re.test(row.text))
    if (!topic) return
    const text = excerpt(row.text, topic.re)
    if (text && text.length > 80) byTopic.get(topic.key).push({ text, party: row.party || '', topic: topic.key })
  }
  let searchWorked = true
  for (const [i, topic] of TOPICS.entries()) {
    progress(0.05 + i * 0.05, t(`Suche Reden zum Thema ${topic.de} …`, `Searching speeches on ${topic.en} …`))
    try {
      const data = await getJson(`${DATASET}/search?${DS}&query=${encodeURIComponent(topic.query)}&offset=0&length=100`, 8000)
      data.rows.forEach((r) => add(r.row))
    } catch {
      searchWorked = false
      break
    }
  }
  if (!searchWorked) {
    // full-text index slow / not available (often 502 or "index loading"): random pages + keyword filter
    byTopic.forEach((list) => { list.length = 0 })
    const rand = mulberry32(17)
    for (let page = 0; page < 14; page++) {
      progress(0.05 + page * 0.02, t(`Lade Reden (Seite ${page + 1} / 14, je ≈ 0,3 MB) …`, `Loading speeches (page ${page + 1} / 14, ≈ 0.3 MB each) …`))
      const offset = Math.floor(rand() * (TEST_ROWS - 100))
      const data = await getJson(`${DATASET}/rows?${DS}&offset=${offset}&length=100`)
      data.rows.forEach((r) => add(r.row))
    }
  }
  // balance parties within each topic (round robin)
  const out = []
  for (const list of byTopic.values()) {
    const groups = new Map()
    list.forEach((d) => { if (!groups.has(d.party)) groups.set(d.party, []); groups.get(d.party).push(d) })
    const queues = [...groups.values()]
    let picked = 0
    for (let round = 0; picked < PER_TOPIC && queues.some((q) => q.length); round++) {
      for (const q of queues) if (q.length && picked < PER_TOPIC) { out.push(q.shift()); picked++ }
    }
  }
  if (out.length < 20) throw new Error(t('Zu wenige Reden gefunden – Datensatz-Server nicht erreichbar?', 'Too few speeches found – dataset server unreachable?'))
  return out
}

// ------------------------------------------------------------------ embeddings + PCA
async function embed(texts, prefix = 'query: ') {
  const out = await extractor(texts.map((s) => prefix + s), { pooling: 'mean', normalize: true })
  return out.tolist()
}
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)

function fitPca(vectors) {
  const d = vectors[0].length
  const mean = new Array(d).fill(0)
  vectors.forEach((v) => v.forEach((x, i) => { mean[i] += x / vectors.length }))
  const X = vectors.map((v) => v.map((x, i) => x - mean[i]))
  const comps = []
  const rand = mulberry32(3)
  for (let c = 0; c < 2; c++) {
    let w = Array.from({ length: d }, () => rand() - 0.5)
    for (let it = 0; it < 100; it++) {
      const next = new Array(d).fill(0)
      for (const x of X) { const s = dot(x, w); for (let i = 0; i < d; i++) next[i] += s * x[i] }
      for (const prev of comps) { const s = dot(next, prev); for (let i = 0; i < d; i++) next[i] -= s * prev[i] }
      const norm = Math.hypot(...next) || 1
      w = next.map((v) => v / norm)
    }
    comps.push(w)
  }
  return { mean, comps, project: (v) => comps.map((cvec) => dot(v.map((x, i) => x - mean[i]), cvec)) }
}

// ------------------------------------------------------------------ map
let bounds = null
function drawMap() {
  const canvas = $('#map')
  const ctx = fitCanvas(canvas)
  const W = canvas.width, H = canvas.height
  ctx.clearRect(0, 0, W, H)
  if (!docs.length) return
  const pts = docs.map((d) => [d.x, d.y]).concat(star ? [[star.x, star.y]] : [])
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const pad = 0.06
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  bounds = {
    sx: (x) => (pad + ((x - x0) / (x1 - x0 || 1)) * (1 - 2 * pad)) * W,
    sy: (y) => (1 - pad - ((y - y0) / (y1 - y0 || 1)) * (1 - 2 * pad)) * H
  }
  const u = Math.min(W, H * 1.6) / 100
  docs.forEach((d, i) => {
    ctx.fillStyle = colorBy === 'topic' ? TOPICS.find((tp) => tp.key === d.topic).color : PARTY_COLORS[d.party] || PARTY_COLORS['']
    ctx.beginPath(); ctx.arc(bounds.sx(d.x), bounds.sy(d.y), (i === hoverIdx ? 1.4 : 0.9) * u, 0, Math.PI * 2); ctx.fill()
    if (i === hoverIdx) { ctx.strokeStyle = token('--color-text-strong'); ctx.lineWidth = 0.3 * u; ctx.stroke() }
  })
  if (star) {
    ctx.font = `${5 * u}px sans-serif`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = token('--color-primary')
    ctx.fillText('★', bounds.sx(star.x), bounds.sy(star.y))
  }
}

function renderLegend() {
  const items = colorBy === 'topic'
    ? TOPICS.map((tp) => [t(tp.de, tp.en), tp.color])
    : Object.entries(PARTY_COLORS).filter(([p]) => docs.some((d) => d.party === p)).map(([p, c]) => [p || t('ohne', 'none'), c])
  $('#legend').replaceChildren(...items.map(([label, color]) => el('span', {}, Object.assign(el('i', { class: 'fach-dot' }), { style: `background:${color}` }), label)))
  $('#mapTitle').textContent = t(`${docs.length} Redeausschnitte als Punkte: nah = ähnliche Bedeutung (PCA aus 384 Dimensionen)`, `${docs.length} speech excerpts as points: close = similar meaning (PCA of 384 dimensions)`)
}

function onHover(event) {
  if (!bounds) return
  const r = $('#map').getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const px = (event.clientX - r.left) * dpr, py = (event.clientY - r.top) * dpr
  let best = -1, bestD = Infinity
  docs.forEach((d, i) => { const dd = Math.hypot(bounds.sx(d.x) - px, bounds.sy(d.y) - py); if (dd < bestD) { bestD = dd; best = i } })
  hoverIdx = bestD < 20 * dpr ? best : -1
  const d = docs[hoverIdx]
  $('#hover').textContent = d ? `${d.party || '–'} · ${t(TOPICS.find((tp) => tp.key === d.topic).de, TOPICS.find((tp) => tp.key === d.topic).en)}: „${d.text.slice(0, 220)}…“` : t('Maus über einen Punkt: Redeausschnitt anzeigen.', 'Hover a point to see the speech excerpt.')
  drawMap()
}

// ------------------------------------------------------------------ query + zero-shot
async function embedQuery() {
  const text = $('#query').value.trim()
  if (!text) return
  const [vec] = await embed([text])
  const [x, y] = pca.project(vec)
  star = { x, y }
  const ranked = docs.map((d) => ({ d, s: dot(vec, d.vec) })).sort((a, b) => b.s - a.s).slice(0, 5)
  $('#neighbours').replaceChildren(...ranked.map(({ d, s }) => el('li', {}, el('b', { text: fmt(s, 2) }), el('span', { text: `${d.party || '–'}: ${d.text.slice(0, 150)}…` }))))
  drawMap()
}

let labels = null
function renderLabelInputs() {
  $('#labels').replaceChildren(...labels.map((label, i) => {
    const input = el('input', { class: 'pol-input', value: label })
    input.addEventListener('input', () => { labels[i] = input.value })
    return input
  }))
}
async function classify() {
  const sentence = $('#query').value.trim()
  const list = labels.map((s) => s.trim()).filter(Boolean)
  if (!sentence || !list.length) return
  const [q, ...vecs] = await embed([sentence, ...list.map((l) => t(`Dieser Text handelt von ${l}.`, `This text is about ${l}.`))])
  const sims = vecs.map((v) => dot(q, v))
  const ex = sims.map((s) => Math.exp((s - Math.max(...sims)) / 0.01)) // e5 was trained with temperature 0.01
  const sum = ex.reduce((a, b) => a + b, 0)
  renderBars($('#zs'), list.map((l, i) => ({ name: l, value: ex[i] / sum })).sort((a, b) => b.value - a.value))
  $('#zsNote').textContent = t('Das Modell hat keine Meinung – es misst nur sprachliche Nähe zu den vorgegebenen Etiketten. Wer die Etiketten formuliert, bestimmt das Ergebnis mit.', 'The model has no opinion – it only measures linguistic closeness to the given labels. Whoever words the labels co-determines the result.')
}

// ------------------------------------------------------------------ setup
await gate($('#gate'), {
  title: t('Wie nah sind sich Reden?', 'How close are speeches?'),
  text: t('Echte Bundestagsreden werden in Vektoren („Embeddings“) übersetzt: Bedeutung wird zu Geometrie. Lädt ein Sprachmodell (≈ 135 MB inkl. Tokenizer) und ≈ 1,5–4 MB Redetexte.', 'Real Bundestag speeches are turned into vectors (“embeddings”): meaning becomes geometry. Loads a language model (≈ 135 MB incl. tokenizer) and ≈ 1.5–4 MB of speech text.'),
  mb: 140,
  load: async (progress) => {
    const raw = await fetchSpeeches(progress)
    extractor = await loadPipeline('feature-extraction', 'Xenova/multilingual-e5-small', (p, msg) => progress(0.3 + 0.5 * p, msg))
    const vecs = []
    for (let i = 0; i < raw.length; i += 8) {
      progress(0.8 + (0.2 * i) / raw.length, t(`Bette Reden ein: ${i} / ${raw.length}`, `Embedding speeches: ${i} / ${raw.length}`))
      vecs.push(...await embed(raw.slice(i, i + 8).map((d) => d.text), 'passage: '))
    }
    raw.forEach((d, i) => { d.vec = vecs[i] })
    docs = raw
    pca = fitPca(vecs)
    docs.forEach((d) => { [d.x, d.y] = pca.project(d.vec) })
  }
})
$('#gate').remove()
$('#app').classList.remove('sa-hidden')
labels = [t('Sicherheit', 'security'), t('Migration', 'migration'), t('Menschenrechte', 'human rights')]
renderLabelInputs()
const setColor = (mode) => {
  colorBy = mode
  $('#byTopic').classList.toggle('is-active', mode === 'topic')
  $('#byParty').classList.toggle('is-active', mode === 'party')
  renderLegend(); drawMap()
}
$('#byTopic').addEventListener('click', () => setColor('topic'))
$('#byParty').addEventListener('click', () => setColor('party'))
$('#embed').addEventListener('click', () => { embedQuery(); classify() })
$('#query').addEventListener('keydown', (e) => { if (e.key === 'Enter') embedQuery() })
$('#classify').addEventListener('click', classify)
$('#reframe').addEventListener('click', () => {
  const a = t('Sicherheit', 'security'), b = t('Abschottung', 'isolation')
  labels[0] = labels[0] === a ? b : a
  renderLabelInputs()
  classify()
})
$('#map').addEventListener('pointermove', onHover)
new ResizeObserver(drawMap).observe($('#map'))
renderLegend()
onHover({ clientX: -1e4, clientY: -1e4 })
await embedQuery()
await classify()
