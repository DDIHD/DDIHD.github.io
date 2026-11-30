/**
 * Geschichte demo: OCR → NER → geocoding, with the error of each stage visible.
 * - Page: our own 19th-century style text, rendered in a Fraktur font with simulated ageing, so the
 *   ground truth is known and the character error rate (CER) can be computed exactly.
 * - OCR: Tesseract.js 5 with "deu" (tessdata best_int) vs. "frak2021" (UB Mannheim, tessdata_fast).
 * - Names: dictionary lookup in a small built-in gazetteer, or the AI NER model
 *   Xenova/distilbert-base-multilingual-cased-ner-hrl (Transformers.js, loaded on demand).
 */
import { $, el, fitCanvas, forwardKeys, gate, loadScript, mulberry32, pct, t, token, translate } from '../fach-common/fach.js'
import { loadPipeline } from './transformers.js'

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
const FRAK_PATH = 'https://ub-backup.bib.uni-mannheim.de/~stweil/tesstrain/frak2021/tessdata_fast'
const FRAK_LANG = 'frak2021_0.905'
const TOPO = 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js'
const ATLAS = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json'

// Own text in 19th-century style (no real source), many place names incl. historical spellings.
const PAGE_TEXT = `Bericht aus der Pfalz.

Am vergangenen Montag verließ der Dampfer Heidelberg den Hafen und fuhr über Mannheim nach Mainz, wo zahlreiche Reisende aus Frankfurt und Darmstadt zustiegen. Von dort ging die Fahrt den Rhein hinab bis Coblenz und Cöln.

Der Bürgermeister von Speyer, Herr Friedrich Weber, berichtete der Versammlung in Carlsruhe von den neuen Eisenbahnplänen nach Stuttgart und München. Auch aus Straßburg und Basel trafen Briefe ein, und die Handelskammer zu Worms wünscht eine Verbindung nach Paris.`

// Small gazetteer: name, variants, lat, lon (coordinates rounded to 0.01°).
const GAZETTEER = [
  ['Heidelberg', [], 49.40, 8.69], ['Mannheim', [], 49.49, 8.47], ['Mainz', ['Maynz'], 50.00, 8.27],
  ['Frankfurt', ['Franckfurt', 'Frankfurth'], 50.11, 8.68], ['Darmstadt', [], 49.87, 8.65], ['Koblenz', ['Coblenz', 'Coblentz'], 50.36, 7.59],
  ['Köln', ['Cöln', 'Coeln', 'Koeln', 'Cölln'], 50.94, 6.96], ['Speyer', ['Speier'], 49.32, 8.43], ['Karlsruhe', ['Carlsruhe'], 49.01, 8.40],
  ['Stuttgart', ['Stutgard'], 48.78, 9.18], ['München', ['Muenchen'], 48.14, 11.58], ['Straßburg', ['Strassburg', 'Strasbourg'], 48.58, 7.75],
  ['Basel', ['Basle'], 47.56, 7.59], ['Worms', [], 49.63, 8.36], ['Paris', [], 48.86, 2.35], ['Wiesbaden', [], 50.08, 8.24],
  ['Bonn', [], 50.73, 7.10], ['Trier', ['Trarbach'], 49.75, 6.64], ['Freiburg', [], 47.99, 7.85], ['Ulm', [], 48.40, 9.99],
  ['Augsburg', [], 48.37, 10.90], ['Nürnberg', ['Nuernberg'], 49.45, 11.08], ['Würzburg', ['Wuerzburg'], 49.79, 9.95],
  ['Berlin', [], 52.52, 13.40], ['Hamburg', [], 53.55, 9.99], ['Wien', [], 48.21, 16.37], ['Leipzig', [], 51.34, 12.37],
  ['Dresden', [], 51.05, 13.74], ['Bruchsal', [], 49.12, 8.60], ['Pforzheim', [], 48.89, 8.70], ['Heilbronn', [], 49.14, 9.22],
  ['Kassel', ['Cassel'], 51.31, 9.48], ['Düsseldorf', [], 51.23, 6.78], ['Aachen', [], 50.78, 6.08], ['Zürich', [], 47.37, 8.54],
  ['Konstanz', ['Constanz'], 47.66, 9.18], ['Weinheim', [], 49.55, 8.67], ['Bingen', [], 49.97, 7.90], ['Pfalz', ['Palatinat'], 49.35, 7.95]
]
const norm = (s) => s.toLowerCase().replace(/ſ/g, 's').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]/g, '')
const GAZ = GAZETTEER.flatMap(([name, variants, lat, lon]) => [name, ...variants].map((v) => ({ key: norm(v), name, lat, lon })))

function levenshtein(a, b) {
  const m = a.length, n = b.length
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]
}
function geocode(word) {
  const k = norm(word)
  if (k.length < 3) return null
  let best = null
  for (const g of GAZ) {
    const d = g.key === k ? 0 : Math.abs(g.key.length - k.length) <= 1 && k.length >= 5 ? levenshtein(g.key, k) : 9
    if (d <= 1 && (!best || d < best.d)) best = { ...g, d }
  }
  return best
}
const cer = (ocr, gt) => {
  const a = ocr.replace(/\s+/g, ' ').trim()
  const b = gt.replace(/\s+/g, ' ').trim()
  return levenshtein(a, b) / b.length
}

translate()
forwardKeys()

let tesseract = { deu: null, frak: null }
let ner = null
let nerMode = 'dict'
const ocrText = { deu: '', frak: '', gt: PAGE_TEXT }
let custom = null // uploaded image
let world = null

// ------------------------------------------------------------------ page rendering
function renderPage() {
  const canvas = $('#scan')
  const age = Number($('#age').value)
  $('#ageVal').textContent = pct(age)
  if (custom) {
    canvas.width = custom.width; canvas.height = custom.height
    canvas.getContext('2d').drawImage(custom, 0, 0)
    return
  }
  const W = 1100, H = 900
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  const rand = mulberry32(5)
  ctx.fillStyle = `rgb(${250 - age * 30}, ${244 - age * 40}, ${228 - age * 60})`
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.rotate((age * 1.2 * Math.PI) / 180)
  ctx.translate(-W / 2, -H / 2)
  ctx.filter = age > 0 ? `blur(${age * 1.3}px)` : 'none'
  ctx.fillStyle = `rgba(30, 22, 15, ${1 - age * 0.35})`
  ctx.font = '36px UnifrakturMaguntia'
  ctx.textBaseline = 'top'
  let y = 50
  const maxW = W - 120
  for (const para of PAGE_TEXT.split('\n')) {
    if (!para.trim()) { y += 18; continue }
    let line = ''
    for (const word of para.split(' ')) {
      const test = line ? `${line} ${word}` : word
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, 60, y); y += 50; line = word } else line = test
    }
    ctx.fillText(line, 60, y); y += 50
  }
  ctx.restore()
  // speckles, stains and faded spots
  const img = ctx.getImageData(0, 0, W, H)
  for (let i = 0; i < img.data.length; i += 4) {
    const r = rand()
    if (r < age * 0.05) { const v = 40 + rand() * 60; img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v }
    else if (r > 1 - age * 0.12) { img.data[i] = 245; img.data[i + 1] = 236; img.data[i + 2] = 215 }
  }
  ctx.putImageData(img, 0, 0)
  ctx.fillStyle = `rgba(150, 110, 60, ${age * 0.25})`
  for (let s = 0; s < age * 8; s++) { ctx.beginPath(); ctx.arc(rand() * W, rand() * H, 30 + rand() * 90, 0, Math.PI * 2); ctx.fill() }
}

// ------------------------------------------------------------------ OCR
async function runOcr() {
  const canvas = $('#scan')
  $('#ocr').disabled = true
  try {
    for (const key of ['deu', 'frak']) {
      $('#ocrStatus').textContent = t(`Erkenne mit „${key === 'deu' ? 'deu' : 'frak2021'}“ …`, `Recognising with “${key === 'deu' ? 'deu' : 'frak2021'}” …`)
      const started = performance.now()
      const { data } = await tesseract[key].recognize(canvas)
      ocrText[key] = data.text.trim()
      $(key === 'deu' ? '#txtDeu' : '#txtFrak').textContent = ocrText[key]
      $(key === 'deu' ? '#cerDeu' : '#cerFrak').textContent = custom ? ` · ${Math.round((performance.now() - started) / 100) / 10} s` : ` · CER ${pct(cer(ocrText[key], PAGE_TEXT), 1)}`
    }
    $('#ocrStatus').textContent = custom ? t('Eigener Scan: keine Transkription → keine CER.', 'Own scan: no transcription → no CER.') : ''
    await runNer()
  } finally {
    $('#ocr').disabled = false
  }
}

// ------------------------------------------------------------------ names
async function entities(text) {
  if (nerMode === 'dict') {
    const out = []
    for (const m of text.matchAll(/[\p{L}ſ]+/gu)) {
      const g = geocode(m[0])
      if (g && /^\p{Lu}/u.test(m[0])) out.push({ word: m[0], type: 'LOC', start: m.index, end: m.index + m[0].length })
    }
    return out
  }
  const tokens = await ner(text)
  const merged = []
  for (const tok of tokens) {
    const type = tok.entity.replace(/^[BI]-/, '')
    const piece = tok.word.startsWith('##') ? tok.word.slice(2) : tok.word
    const last = merged[merged.length - 1]
    if (last && (tok.word.startsWith('##') || (tok.entity.startsWith('I-') && last.type === type))) {
      last.word += tok.word.startsWith('##') ? piece : ` ${piece}`
    } else merged.push({ word: piece, type })
  }
  let pos = 0
  return merged.map((e) => {
    const idx = text.indexOf(e.word, pos)
    if (idx < 0) return null
    pos = idx + e.word.length
    return { ...e, start: idx, end: idx + e.word.length }
  }).filter(Boolean)
}

async function runNer() {
  const key = $('#input').value
  const text = ocrText[key] || ''
  const box = $('#ner')
  if (!text) { box.textContent = t('Erst OCR starten.', 'Run OCR first.'); drawMap([]); return }
  $('#nerStatus').textContent = t('Suche Namen …', 'Finding names …')
  const ents = await entities(text)
  const places = []
  const parts = []
  let pos = 0
  for (const e of ents) {
    parts.push(text.slice(pos, e.start))
    let cls = e.type === 'PER' ? 'ent-per' : e.type === 'ORG' ? 'ent-org' : ''
    let title = e.type
    if (e.type === 'LOC') {
      const g = geocode(e.word)
      cls = g ? 'ent-ok' : 'ent-miss'
      title = g ? `→ ${g.name}` : t('nicht im Ortsverzeichnis', 'not in gazetteer')
      if (g) places.push({ ...g, word: e.word })
    }
    parts.push(el('span', { class: `ent ${cls}`, title: `${e.type}: ${title}`, text: text.slice(e.start, e.end) }))
    pos = e.end
  }
  parts.push(text.slice(pos))
  box.replaceChildren(...parts)
  const found = new Set(places.map((p) => p.name))
  const expected = ['Heidelberg', 'Mannheim', 'Mainz', 'Frankfurt', 'Darmstadt', 'Koblenz', 'Köln', 'Speyer', 'Karlsruhe', 'Stuttgart', 'München', 'Straßburg', 'Basel', 'Worms', 'Paris', 'Pfalz']
  const hits = expected.filter((n) => found.has(n)).length
  $('#nerStatus').textContent = custom ? '' : t(`${hits} von ${expected.length} Orten der Seite auf der Karte.`, `${hits} of ${expected.length} places of the page on the map.`)
  drawMap(places)
}

// ------------------------------------------------------------------ map
const VIEW = { lon0: 1.5, lon1: 13.5, lat0: 46.6, lat1: 52.2 }
let lastPlaces = []
function drawMap(places = lastPlaces) {
  lastPlaces = places
  const canvas = $('#map')
  const ctx = fitCanvas(canvas)
  const W = canvas.width, H = canvas.height
  ctx.clearRect(0, 0, W, H)
  const k = Math.cos((50.5 * Math.PI) / 180)
  const spanX = (VIEW.lon1 - VIEW.lon0) * k
  const spanY = VIEW.lat1 - VIEW.lat0
  const scale = Math.min(W / spanX, H / spanY)
  const ox = (W - spanX * scale) / 2
  const oy = (H - spanY * scale) / 2
  const px = (lon) => ox + (lon - VIEW.lon0) * k * scale
  const py = (lat) => oy + (VIEW.lat1 - lat) * scale
  const u = Math.min(W, H) / 100
  if (world) {
    ctx.fillStyle = token('--color-surface-soft')
    ctx.strokeStyle = token('--color-border-strong')
    ctx.lineWidth = Math.max(1, 0.25 * u)
    for (const f of world.features) {
      const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : []
      ctx.beginPath()
      for (const poly of polys) for (const ring of poly) ring.forEach(([lon, lat], i) => (i ? ctx.lineTo(px(lon), py(lat)) : ctx.moveTo(px(lon), py(lat))))
      ctx.fill('evenodd'); ctx.stroke()
    }
  }
  ctx.font = `${3.2 * u}px redhatmono, sans-serif`
  ctx.textBaseline = 'middle'
  const seen = new Set()
  for (const p of places) {
    if (seen.has(p.name)) continue
    seen.add(p.name)
    ctx.fillStyle = 'rgba(70,170,95,0.95)'
    ctx.beginPath(); ctx.arc(px(p.lon), py(p.lat), 1.2 * u, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = token('--color-text-strong')
    ctx.fillText(p.name, px(p.lon) + 1.8 * u, py(p.lat))
  }
  $('#mapTitle').textContent = t(`Karte: ${seen.size} Orte`, `Map: ${seen.size} places`)
}

// ------------------------------------------------------------------ setup
await gate($('#gate'), {
  title: t('Vom Frakturdruck zur Karte', 'From Fraktur print to map'),
  text: t('Eine KI-Pipeline in drei Schritten: Texterkennung → Namenserkennung → Geokodierung. Jeder Fehler wird an den nächsten Schritt weitergegeben. Lädt Tesseract.js mit zwei Sprachmodellen und eine Kartengrundlage.', 'A three-step AI pipeline: text recognition → named entity recognition → geocoding. Every error is passed on to the next step. Loads Tesseract.js with two language models and a base map.'),
  mb: 13,
  load: async (progress) => {
    progress(0.05, t('Schrift + Karte …', 'Font + map …'))
    await document.fonts.load('36px UnifrakturMaguntia')
    await loadScript(TOPO)
    const topo = await (await fetch(ATLAS)).json()
    world = window.topojson.feature(topo, topo.objects.countries)
    progress(0.3, 'Tesseract.js + deu …')
    await loadScript(TESSERACT)
    tesseract.deu = await window.Tesseract.createWorker('deu', 1)
    progress(0.6, 'frak2021 (UB Mannheim, ≈ 5 MB) …')
    tesseract.frak = await window.Tesseract.createWorker(FRAK_LANG, 1, { langPath: FRAK_PATH, gzip: false })
  }
})
$('#gate').remove()
$('#app').classList.remove('sa-hidden')

const input = $('#input')
;[['frak', t('Eingang: frak2021-OCR', 'Input: frak2021 OCR')], ['deu', t('Eingang: deu-OCR', 'Input: deu OCR')], ['gt', t('Eingang: perfekte Transkription', 'Input: perfect transcription')]]
  .forEach(([v, label]) => input.append(el('option', { value: v, text: label })))
input.addEventListener('change', runNer)
$('#age').addEventListener('input', () => { custom = null; renderPage() })
$('#age').addEventListener('change', runOcr)
$('#ocr').addEventListener('click', runOcr)
$('#file').addEventListener('change', async (e) => {
  const file = e.target.files[0]
  if (!file) return
  custom = await createImageBitmap(file)
  renderPage()
  runOcr()
})
const setMode = async (mode) => {
  if (mode === 'ai' && !ner) {
    $('#ai').disabled = true
    try {
      ner = await loadPipeline('token-classification', 'Xenova/distilbert-base-multilingual-cased-ner-hrl', (p, msg) => { $('#nerStatus').textContent = `${t('Lade KI-NER', 'Loading AI NER')}: ${pct(p)} · ${msg}` })
    } catch (error) {
      $('#nerStatus').textContent = `${t('Fehler', 'Error')}: ${error.message}`
      $('#ai').disabled = false
      return
    }
    $('#ai').disabled = false
  }
  nerMode = mode
  $('#dict').classList.toggle('is-active', mode === 'dict')
  $('#ai').classList.toggle('is-active', mode === 'ai')
  runNer()
}
$('#dict').addEventListener('click', () => setMode('dict'))
$('#ai').addEventListener('click', () => setMode('ai'))
new ResizeObserver(() => drawMap()).observe($('#map'))
renderPage()
drawMap([])
runOcr()
