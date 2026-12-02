/**
 * Helpers for the standalone faculty demos (apps/fach-…/index.html). Plain ES module, no build step.
 *
 * - t(de, en): same rule as public/external/i18n.js (language = this document's <html lang>, "de").
 * - forwardKeys(): arrow keys etc. reach the deck when the demo has focus.
 * - gate(): "load model (≈ X MB)" button + progress; models are never fetched before the click.
 */
// The faculty demos are German regardless of the deck language: the language comes from this page's <html lang>.
const docLang = document.documentElement.lang
export const isEnglish = docLang === 'en'
export const locale = isEnglish ? 'en-US' : 'de-DE'
export const t = (de, en) => (isEnglish ? en : de)
document.documentElement.lang = isEnglish ? 'en' : 'de'

// Enlarged demo page (lib/fach-page.js posts {type: 'fach-enlarge', on}): the stage drops its 16:10 shape
// and fills the whole iframe (.sa-fill in standalone.css); canvases redraw on the resize event.
window.addEventListener('message', (e) => {
  if (e.source !== window.parent || e.data?.type !== 'fach-enlarge') return
  document.documentElement.classList.toggle('sa-fill', !!e.data.on)
  window.dispatchEvent(new Event('resize'))
})

/** Seeded PRNG (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = a
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d }) : '–')
export const pct = (v, d = 0) => `${fmt(v * 100, d)} %`
export const $ = (sel, root = document) => root.querySelector(sel)
export const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v
    else if (k === 'text') node.textContent = v
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
    else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children) node.append(c)
  return node
}

/** Fills every [data-t] element with its German or English text: data-t="Deutsch|English". */
export function translate(root = document) {
  root.querySelectorAll('[data-t]').forEach((node) => {
    const [de, en] = node.dataset.t.split('|')
    node.textContent = t(de, en ?? de)
  })
  root.querySelectorAll('[data-t-title]').forEach((node) => {
    const [de, en] = node.dataset.tTitle.split('|')
    node.title = t(de, en ?? de)
  })
}

const isEditable = (n) => n && (n.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName))
/** Forwards navigation keys to the embedding slide/deck (unless a control handled them). */
export function forwardKeys() {
  if (window.parent === window) return
  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || isEditable(event.target)) return
    if (event.key === ' ' || event.key === 'Enter') return
    try { window.parent.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, bubbles: true })) } catch { /* cross-origin */ }
  })
}

/** Loads a classic script once. */
const loaded = new Map()
export function loadScript(src) {
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = src
      s.crossOrigin = 'anonymous'
      s.onload = resolve
      s.onerror = () => reject(new Error(`${t('Konnte nicht laden', 'Could not load')}: ${src}`))
      document.head.appendChild(s)
    }))
  }
  return loaded.get(src)
}

/**
 * Shows a load gate in `container` until the user clicks; `load(progress)` does the work
 * (progress(0…1, text)). Resolves with load()'s result; on error the gate shows it and allows a retry.
 */
export function gate(container, { title, text, mb, load }) {
  return new Promise((resolve) => {
    const bar = el('span')
    const progress = el('div', { class: 'sa-progress sa-hidden' }, bar)
    const status = el('p', { class: 'sa-small' })
    const button = el('button', { class: 'fach-btn fach-btn--primary', type: 'button', text: `${t('Modelle laden', 'Load models')} (≈ ${mb} MB)` })
    const box = el('div', { class: 'sa-gate' }, el('h2', { text: title }), el('p', { text }), button, progress, status)
    container.replaceChildren(box)
    button.addEventListener('click', async () => {
      button.disabled = true
      progress.classList.remove('sa-hidden')
      status.classList.remove('sa-error')
      try {
        const result = await load((p, msg) => {
          bar.style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`
          if (msg) status.textContent = msg
        })
        box.remove()
        // tells the demo page (lib/fach-page.js) that the app is running → it offers the enlarge button
        try { window.parent.postMessage({ type: 'fach-ready' }, '*') } catch { /* standalone */ }
        resolve(result)
      } catch (error) {
        console.error(error)
        status.textContent = `${t('Fehler', 'Error')}: ${error.message || error}`
        status.classList.add('sa-error')
        button.disabled = false
        button.textContent = t('Erneut versuchen', 'Try again')
      }
    })
  })
}

/** Canvas buffer follows its CSS box × devicePixelRatio; returns the 2D context. */
export function fitCanvas(canvas) {
  const r = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const w = Math.max(1, Math.round(r.width * dpr))
  const h = Math.max(1, Math.round(r.height * dpr))
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  return canvas.getContext('2d')
}

/** CSS custom property value (for canvas colours). */
export const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** Horizontal confidence bars (top-k lists). items: [{ name, sub, value, dim }] */
export function renderBars(container, items) {
  container.replaceChildren(...items.map((it) => el('div', { class: `sa-bar${it.dim ? ' is-dim' : ''}` },
    el('span', { class: 'sa-bar-name', title: it.sub ? `${it.name} (${it.sub})` : it.name }, it.name, ...(it.sub ? [' ', el('small', { text: it.sub })] : [])),
    el('span', { class: 'sa-bar-track' }, Object.assign(el('span', { class: 'sa-bar-fill' }), { style: `width:${Math.max(0, Math.min(1, it.value)) * 100}%` })),
    el('span', { class: 'sa-bar-value', text: pct(it.value) })
  )))
}
