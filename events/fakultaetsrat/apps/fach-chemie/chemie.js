/**
 * Chemie demo: RDKit.js (validation, canonical SMILES, SVG, descriptors) + the mol.dev solubility
 * deep ensemble (github.com/ur-whitelab/mol.dev, MIT; 10 × bidirectional LSTM on SELFIES tokens,
 * each model outputs mean and variance of logS). Epistemic uncertainty = disagreement of the 10 models.
 * Example molecules come with precomputed SELFIES (selfies 2.1.1); own SMILES are encoded by
 * selfies in Pyodide (loaded on demand).
 */
import { $, el, fitCanvas, fmt, forwardKeys, gate, loadScript, t, token, translate } from '../fach-common/fach.js'

const TF_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js'
const RDKIT_BASE = 'https://cdn.jsdelivr.net/npm/@rdkit/rdkit@2025.3.4-1.0.0/dist/'
// raw GitHub first (jsDelivr sometimes refuses files of this repo with 403), jsDelivr as fallback
const MOLDEV_SOURCES = [
  'https://raw.githubusercontent.com/ur-whitelab/mol.dev/1f7ec556bb353bf73f00022dc1680e1b762cef17/models/',
  'https://cdn.jsdelivr.net/gh/ur-whitelab/mol.dev@1f7ec556bb353bf73f00022dc1680e1b762cef17/models/'
]
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
const N_MODELS = 10

// lit: approximate experimental logS from the water solubility in g/L (rounded literature values)
const MOLECULES = [
  { key: 'ethanol', de: 'Ethanol', en: 'Ethanol', smiles: 'CCO', selfies: '[C][C][O]', lit: null, litText: () => t('mischbar', 'miscible') },
  { key: 'hexane', de: 'Hexan', en: 'Hexane', smiles: 'CCCCCC', selfies: '[C][C][C][C][C][C]', gl: 0.0095, mw: 86.18 },
  { key: 'glucose', de: 'Glucose', en: 'Glucose', smiles: 'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O', selfies: '[O][C][C@H1][O][C][Branch1][C][O][C@H1][Branch1][C][O][C@@H1][Branch1][C][O][C@@H1][Ring1][=Branch2][O]', gl: 909, mw: 180.16 },
  { key: 'caffeine', de: 'Koffein', en: 'Caffeine', smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', selfies: '[C][N][C][=N][C][=C][Ring1][Branch1][C][=Branch1][C][=O][N][Branch1][C][C][C][=Branch1][C][=O][N][Ring1][=Branch2][C]', gl: 21.6, mw: 194.19 },
  { key: 'aspirin', de: 'Aspirin', en: 'Aspirin', smiles: 'CC(=O)Oc1ccccc1C(=O)O', selfies: '[C][C][=Branch1][C][=O][O][C][=C][C][=C][C][=C][Ring1][=Branch1][C][=Branch1][C][=O][O]', gl: 3, mw: 180.16 },
  { key: 'paracetamol', de: 'Paracetamol', en: 'Paracetamol', smiles: 'CC(=O)Nc1ccc(O)cc1', selfies: '[C][C][=Branch1][C][=O][N][C][=C][C][=C][Branch1][C][O][C][=C][Ring1][#Branch1]', gl: 14, mw: 151.16 },
  { key: 'naphthalene', de: 'Naphthalin', en: 'Naphthalene', smiles: 'c1ccc2ccccc2c1', selfies: '[C][=C][C][=C][C][=C][C][=C][C][Ring1][=Branch1][=C][Ring1][#Branch2]', gl: 0.031, mw: 128.17 },
  { key: 'cholesterol', de: 'Cholesterin', en: 'Cholesterol', smiles: 'CC(C)CCC[C@@H](C)[C@H]1CC[C@H]2[C@@H]3CC=C4C[C@@H](O)CC[C@]4(C)[C@H]3CC[C@]12C', selfies: '[C][C][Branch1][C][C][C][C][C][C@@H1][Branch1][C][C][C@H1][C][C][C@H1][C@@H1][C][C][=C][C][C@@H1][Branch1][C][O][C][C][C@][Ring1][#Branch1][Branch1][C][C][C@H1][Ring1][N][C][C][C@][Ring2][Ring1][Ring1][Ring1][S][C]', lit: null, litText: () => t('praktisch unlöslich', 'practically insoluble') },
  { key: 'ferrocene', de: 'Ferrocen (Metall!)', en: 'Ferrocene (metal!)', smiles: '[CH-]1C=CC=C1.[CH-]1C=CC=C1.[Fe+2]', selfies: '[CH1-1][C][=C][C][=C][Ring1][Branch1].[CH1-1][C][=C][C][=C][Ring1][Branch1].[Fe+2]', lit: null, litText: () => t('unlöslich', 'insoluble'), exotic: true }
]
MOLECULES.forEach((m) => { if (m.gl) m.lit = Math.log10(m.gl / m.mw) })

translate()
forwardKeys()

let RDKit = null
let models = []
let vocab = null
let pyodide = null
let current = null
let prediction = null

// ------------------------------------------------------------------ loading
async function loadAll(progress) {
  progress(0.02, 'TensorFlow.js …')
  await loadScript(TF_URL)
  progress(0.1, 'RDKit.js (≈ 7 MB) …')
  await loadScript(`${RDKIT_BASE}RDKit_minimal.js`)
  RDKit = await window.initRDKitModule({ locateFile: () => `${RDKIT_BASE}RDKit_minimal.wasm` })
  progress(0.4, t('Vokabular …', 'Vocabulary …'))
  vocab = (await withFallback((base) => fetch(`${base}vocab.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() }))).vocab_stoi
  let done = 0
  progress(0.42, t(`Ensemble: 0 / ${N_MODELS} Modelle (je ≈ 0,75 MB) …`, `Ensemble: 0 / ${N_MODELS} models (≈ 0.75 MB each) …`))
  models = await Promise.all(Array.from({ length: N_MODELS }, async (_, i) => {
    const m = await withFallback((base) => window.tf.loadLayersModel(`${base}${i}/model.json`))
    done++
    progress(0.42 + (0.58 * done) / N_MODELS, t(`Ensemble: ${done} / ${N_MODELS} Modelle (je ≈ 0,75 MB) …`, `Ensemble: ${done} / ${N_MODELS} models (≈ 0.75 MB each) …`))
    return m
  }))
}

async function withFallback(load) {
  let lastError
  for (const base of MOLDEV_SOURCES) {
    try { return await load(base) } catch (error) { lastError = error }
  }
  throw lastError
}

async function selfiesOf(smiles) {
  if (!pyodide) {
    $('#note').textContent = t('Lade Python (Pyodide + selfies, ≈ 12 MB) …', 'Loading Python (Pyodide + selfies, ≈ 12 MB) …')
    await loadScript(`${PYODIDE}pyodide.js`)
    pyodide = await window.loadPyodide({ indexURL: PYODIDE })
    await pyodide.loadPackage('micropip')
    await pyodide.runPythonAsync("import micropip\nawait micropip.install('selfies==2.1.1')\nfrom selfies import encoder")
  }
  pyodide.globals.set('smiles_in', smiles)
  return pyodide.runPython('encoder(smiles_in)')
}

// ------------------------------------------------------------------ prediction
function tokens(selfies) {
  const out = []
  const unknown = []
  for (const m of selfies.matchAll(/\[[^\]]*\]|\./g)) {
    const id = vocab[m[0]]
    if (id === undefined) unknown.push(m[0])
    else out.push(id)
  }
  return { ids: out, unknown }
}

async function predict(selfies) {
  const tf = window.tf
  const { ids, unknown } = tokens(selfies)
  if (!ids.length) return { preds: [], unknown }
  const x = tf.tensor2d([ids], [1, ids.length])
  const preds = []
  for (const model of models) {
    const [mu, v] = model.predict(x)
    preds.push({ mu: (await mu.data())[0], sd: Math.sqrt(Math.max(0, (await v.data())[0])) })
    mu.dispose(); v.dispose()
  }
  x.dispose()
  return { preds, unknown }
}

function combine(preds) {
  const n = preds.length
  const mean = preds.reduce((s, p) => s + p.mu, 0) / n
  const epistemic = Math.sqrt(preds.reduce((s, p) => s + (p.mu - mean) ** 2, 0) / n)
  const total = Math.sqrt(preds.reduce((s, p) => s + p.sd ** 2 + p.mu ** 2, 0) / n - mean ** 2)
  return { mean, epistemic, total }
}

// ------------------------------------------------------------------ view
const DESCRIPTORS = [
  ['exactmw', () => t('Molare Masse (g/mol)', 'Molar mass (g/mol)'), 1],
  ['CrippenClogP', () => t('logP (fettliebend ↑)', 'logP (lipophilic ↑)'), 2],
  ['tpsa', () => t('Polare Oberfläche TPSA (Å²)', 'Polar surface TPSA (Å²)'), 1],
  ['NumHBD', () => t('H-Brücken-Donoren', 'H-bond donors'), 0],
  ['NumHBA', () => t('H-Brücken-Akzeptoren', 'H-bond acceptors'), 0],
  ['NumRotatableBonds', () => t('Drehbare Bindungen', 'Rotatable bonds'), 0]
]

async function show(entry) {
  current = entry
  document.querySelectorAll('#mols .fach-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.key === entry.key))
  const mol = RDKit.get_mol(entry.smiles)
  if (!mol || !mol.is_valid()) {
    mol?.delete()
    $('#note').textContent = t('Ungültiges SMILES – bitte prüfen.', 'Invalid SMILES – please check.')
    return
  }
  $('#name').textContent = entry.name || t(entry.de, entry.en)
  $('#svg').innerHTML = mol.get_svg(420, 300)
  $('#canon').textContent = `SMILES: ${mol.get_smiles()}`
  const desc = JSON.parse(mol.get_descriptors())
  $('#desc').replaceChildren(...DESCRIPTORS.map(([key, label, d]) => el('tr', {}, el('td', { text: label() }), el('td', { text: fmt(desc[key], d) }))))
  entry.mw = entry.mw || desc.exactmw
  mol.delete()
  $('#note').textContent = t('Ensemble rechnet …', 'Ensemble is computing …')
  try {
    const selfies = entry.selfies || await selfiesOf(entry.smiles)
    const { preds, unknown } = await predict(selfies)
    prediction = { preds, unknown, ...(preds.length ? combine(preds) : {}) }
  } catch (error) {
    prediction = null
    $('#note').textContent = `${t('Fehler', 'Error')}: ${error.message}`
    return
  }
  renderPrediction()
}

function renderPrediction() {
  drawEnsemble()
  const p = prediction
  if (!p || !p.preds.length) {
    $('#mean').textContent = '–'; $('#gl').textContent = '–'
    $('#note').textContent = t(`Unbekannte Bausteine ${p?.unknown.join(' ')} – das Modell kann dieses Molekül gar nicht lesen.`, `Unknown tokens ${p?.unknown.join(' ')} – the model cannot read this molecule at all.`)
    return
  }
  $('#mean').textContent = `${fmt(p.mean, 1)} ± ${fmt(p.epistemic, 1)}`
  const gl = 10 ** p.mean * current.mw
  $('#gl').textContent = gl >= 1 ? `${fmt(gl, gl >= 100 ? 0 : 1)} g/L` : gl >= 0.001 ? `${fmt(gl * 1000, 1)} mg/L` : `${gl.toExponential(0)} g/L`
  const level = p.epistemic < 0.35 ? 'good' : p.epistemic < 0.7 ? 'mid' : 'bad'
  $('#ampel').style.background = { good: 'rgba(70,170,95,0.95)', mid: 'rgba(230,150,40,0.95)', bad: 'rgba(200,60,80,0.95)' }[level]
  $('#ampelText').textContent = {
    good: t('Modelle sind sich einig', 'Models agree'),
    mid: t('Modelle sind uneins', 'Models disagree'),
    bad: t('Modelle widersprechen sich stark', 'Models strongly disagree')
  }[level]
  const lit = current.lit !== null && current.lit !== undefined ? `${t('Literatur', 'Literature')} ≈ ${fmt(current.lit, 1)}` : current.litText ? `${t('Literatur', 'Literature')}: ${current.litText()}` : ''
  let note
  if (level === 'bad' || current.exotic) note = t('Das Modell „weiß, dass es nichts weiß“: Solche Moleküle kamen im Training (fast) nicht vor. Die Streuung der 10 Modelle warnt uns.', 'The model “knows that it doesn’t know”: such molecules (almost) never occurred in training. The spread of the 10 models warns us.')
  else if (level === 'mid') note = t('Die 10 Modelle liegen etwas auseinander – die Vorhersage ist eine Größenordnung, kein Messwert.', 'The 10 models spread somewhat – the prediction is an order of magnitude, not a measurement.')
  else note = t('Ähnliche Moleküle kamen im Training vor – die 10 Modelle kommen zu ähnlichen Ergebnissen.', 'Similar molecules occurred in training – the 10 models reach similar results.')
  if (p.unknown.length) note += t(` Ignorierte unbekannte Bausteine: ${p.unknown.join(' ')}.`, ` Ignored unknown tokens: ${p.unknown.join(' ')}.`)
  $('#note').textContent = lit ? `${lit}. ${note}` : note
}

function drawEnsemble() {
  const canvas = $('#ensemble')
  const ctx = fitCanvas(canvas)
  const W = canvas.width, H = canvas.height
  ctx.clearRect(0, 0, W, H)
  const u = Math.min(W, H * 1.6) / 100
  const left = 9 * u, right = W - 2 * u, top = 2 * u, bottom = H - 7 * u
  const x0 = -10, x1 = 2
  const sx = (v) => left + ((Math.max(x0, Math.min(x1, v)) - x0) / (x1 - x0)) * (right - left)
  ctx.font = `${2.6 * u}px redhatmono, sans-serif`
  ctx.fillStyle = token('--color-text-soft')
  ctx.strokeStyle = token('--color-border-soft')
  ctx.lineWidth = Math.max(1, 0.15 * u)
  ctx.textAlign = 'center'
  for (let v = x0; v <= x1; v += 2) {
    ctx.beginPath(); ctx.moveTo(sx(v), top); ctx.lineTo(sx(v), bottom); ctx.stroke()
    ctx.fillText(String(v), sx(v), bottom + 3.2 * u)
  }
  ctx.fillText(t('← schwer löslich      logS      leicht löslich →', '← poorly soluble      logS      highly soluble →'), (left + right) / 2, H - 0.8 * u)
  const p = prediction
  if (!p?.preds?.length) return
  const rowH = (bottom - top) / (p.preds.length + 1.5)
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  p.preds.forEach((m, i) => {
    const y = top + rowH * (i + 0.5)
    ctx.fillStyle = token('--color-text-soft')
    ctx.fillText(`M${i + 1}`, left - 1 * u, y)
    ctx.strokeStyle = 'rgba(211,131,248,0.7)'
    ctx.lineWidth = 0.5 * u
    ctx.beginPath(); ctx.moveTo(sx(m.mu - m.sd), y); ctx.lineTo(sx(m.mu + m.sd), y); ctx.stroke()
    ctx.fillStyle = token('--color-primary')
    ctx.beginPath(); ctx.arc(sx(m.mu), y, 0.9 * u, 0, Math.PI * 2); ctx.fill()
  })
  const y = top + rowH * (p.preds.length + 0.9)
  ctx.fillStyle = token('--color-text-strong')
  ctx.fillText('Ø', left - 1 * u, y)
  ctx.fillStyle = 'rgba(211,131,248,0.3)'
  ctx.fillRect(sx(p.mean - p.total), y - rowH * 0.35, sx(p.mean + p.total) - sx(p.mean - p.total), rowH * 0.7)
  ctx.fillStyle = token('--color-primary')
  ctx.fillRect(sx(p.mean) - 0.4 * u, y - rowH * 0.45, 0.8 * u, rowH * 0.9)
  if (current?.lit !== null && current?.lit !== undefined) {
    ctx.strokeStyle = 'rgba(40,170,190,0.95)'
    ctx.setLineDash([1.2 * u, 0.8 * u])
    ctx.lineWidth = 0.4 * u
    ctx.beginPath(); ctx.moveTo(sx(current.lit), top); ctx.lineTo(sx(current.lit), bottom); ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(40,170,190,0.95)'
    ctx.textAlign = 'left'
    ctx.fillText(t('Literatur', 'literature'), sx(current.lit) + 0.8 * u, top + 1.5 * u)
  }
}

// ------------------------------------------------------------------ setup
await gate($('#gate'), {
  title: t('Löst sich das? – Löslichkeit mit Unsicherheit', 'Does it dissolve? – Solubility with uncertainty'),
  text: t('Zehn neuronale Netze (mol.dev) lesen ein Molekül als Zeichenkette und schätzen, wie gut es sich in Wasser löst. Ihre Uneinigkeit zeigt, wie sicher die Vorhersage ist.', 'Ten neural networks (mol.dev) read a molecule as a string and estimate how well it dissolves in water. Their disagreement shows how certain the prediction is.'),
  mb: 16,
  load: loadAll
})
$('#gate').remove()
$('#app').classList.remove('sa-hidden')
for (const m of MOLECULES) {
  $('#mols').append(el('button', { type: 'button', class: 'fach-btn', 'data-key': m.key, text: t(m.de, m.en), onclick: () => show(m) }))
}
const custom = () => {
  const smiles = $('#smiles').value.trim()
  if (smiles) show({ key: 'custom', name: t('Eigenes Molekül', 'Own molecule'), smiles })
}
$('#smiles').placeholder = t('z. B. CC(C)Cc1ccc(cc1)C(C)C(=O)O (Ibuprofen)', 'e.g. CC(C)Cc1ccc(cc1)C(C)C(=O)O (ibuprofen)')
$('#go').addEventListener('click', custom)
$('#smiles').addEventListener('keydown', (e) => { if (e.key === 'Enter') custom() })
new ResizeObserver(drawEnsemble).observe($('#ensemble'))
show(MOLECULES[3])
