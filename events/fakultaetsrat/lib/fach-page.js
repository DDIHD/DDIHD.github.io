/**
 * Demo page of one faculty (slides/fach-<key>.html): gumdrop headline, demo title, the "KI-Grundlagenkonzept"
 * line, an ⓘ button with a plain-language explanation (popover), the embedded demo and a footer with
 * traffic + licences and a link back to the overview. Next/previous always lead back to the overview.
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
  if (demo.kind === 'vue') {
    embedApp(frame, demo.app)
    return
  }
  if (demo.allow) frame.setAttribute('allow', demo.allow)
  // fach-common/fach.js inside the app forwards navigation keys to this window, which the deck listens to
  frame.addEventListener('load', () => {
    try { matchBackground(frame.contentDocument, getComputedStyle(document.documentElement).getPropertyValue('--slide-bg').trim()) } catch { /* cross-origin */ }
  })
  frame.src = new URL(`../${demo.src}`, import.meta.url).href
}

/** ⓘ button after the title with the layperson explanation (demo.explain). */
function addInfo(title, demo) {
  if (!demo.explain?.length) return
  const { button } = createInfo({ id: 'fach-info', label: 'Erklärung für Einsteiger', title: `${demo.fach}: ${demo.title}`, sections: demo.explain })
  title.append(' ', button)
}
