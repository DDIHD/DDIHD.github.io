/**
 * Demo page of one faculty (slides/fach-<key>.html): gumdrop headline, demo title, the "KI-Grundlagenkonzept"
 * line, an ⓘ button with a plain-language explanation (popover), the embedded demo and a footer with
 * traffic + licences and a link back to the overview. Next/previous always lead back to the overview.
 * Once the demo runs (Vue apps: loaded; standalone apps: models loaded, they post {type: 'fach-ready'}),
 * an enlarge button next to the back link lets the demo take over the head area (title, sub, concept).
 *
 *   import { mountFachDemo } from '../lib/fach-page.js'
 *   mountFachDemo('biologie')
 */
import { initSlide } from './slide.js'
import { embedApp, matchBackground } from './embed.js'
import { fachDemo, goToSlide } from './fach-demos.js'
import { createInfo } from './info-popover.js'

export function mountFachDemo(key) {
  const demo = fachDemo(key)
  document.getElementById('fach-title').textContent = demo.title
  addInfo(document.getElementById('fach-title'), demo)
  document.getElementById('fach-concept').textContent = `KI-Grundlagenkonzept: ${demo.concept}`
  document.getElementById('fach-meta').textContent = `Daten: ${demo.traffic}${demo.trafficExtra ? ` (${demo.trafficExtra})` : ''} · ${demo.licenses.join(' · ')}`
  document.getElementById('fach-back').addEventListener('click', (e) => { e.preventDefault(); goToSlide('overview') })
  initSlide()
  // Demo pages are a hub-and-spoke: forward AND back (keys, deck arrows, keys inside the demo) return to the
  // overview instead of stepping through the other demos. The deck asks window.__deck first; true = handled.
  window.__deck.next = () => { goToSlide('overview'); return true }
  window.__deck.prev = () => { goToSlide('overview'); return true }
  document.documentElement.dataset.deckNav = 'none' // the deck hides its ‹ › buttons here; use „Zurück zur Übersicht“
  const frame = document.querySelector('.slide-app')
  frame.title = `${demo.fach}: ${demo.title}`
  const enlarge = addEnlarge(document.getElementById('fach-back'), frame)
  if (demo.kind === 'vue') {
    frame.addEventListener('load', enlarge.ready, { once: true })
    embedApp(frame, demo.app)
    return
  }
  window.addEventListener('message', (e) => { if (e.source === frame.contentWindow && e.data?.type === 'fach-ready') enlarge.ready() })
  if (demo.allow) frame.setAttribute('allow', demo.allow)
  // fach-common/fach.js inside the app forwards navigation keys to this window, which the deck listens to
  frame.addEventListener('load', () => {
    try { matchBackground(frame.contentDocument, getComputedStyle(document.documentElement).getPropertyValue('--slide-bg').trim()) } catch { /* cross-origin */ }
  })
  frame.src = new URL(`../${demo.src}`, import.meta.url).href
}

const ICON_ENLARGE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
const ICON_SHRINK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'

/** Enlarge toggle after the back link: hides headline, title and concept so the demo grows to the top. */
function addEnlarge(back, frame) {
  const inner = back.closest('.fach-inner')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'fach-enlarge'
  button.hidden = true
  const sync = () => {
    const on = inner.classList.contains('is-enlarged')
    button.innerHTML = on ? ICON_SHRINK : ICON_ENLARGE
    button.title = on ? 'Verkleinern' : 'Vergrößern'
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', String(on))
  }
  button.addEventListener('click', () => {
    inner.classList.toggle('is-enlarged')
    sync()
    // standalone apps (apps/fach-common/fach.js) then fill the taller frame; Vue apps keep their 16:10 stage
    try { frame.contentWindow.postMessage({ type: 'fach-enlarge', on: inner.classList.contains('is-enlarged') }, '*') } catch { /* gone */ }
    button.blur() // keep the arrow keys for the deck
  })
  sync()
  back.after(button)
  return { ready: () => { button.hidden = false } }
}

/** ⓘ button after the title with the layperson explanation (demo.explain). */
function addInfo(title, demo) {
  if (!demo.explain?.length) return
  const { button } = createInfo({ id: 'fach-info', label: 'Erklärung für Einsteiger', title: `${demo.fach}: ${demo.title}`, sections: demo.explain })
  title.append(' ', button)
}
