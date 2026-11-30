/**
 * ⓘ info popover shared by the faculty slides: hover shows the panel, a click pins it open,
 * Escape or a click outside closes it (native Popover API, top layer, centred by the browser).
 *
 *   const { button, panel } = createInfo({ id: 'fach-info', label: 'Erklärung anzeigen', title, sections })
 *   someElement.append(button)
 *
 * sections: [[heading, text], …] (heading may be empty). Styles: .fach-info-btn / .fach-info in lib/fach-page.css.
 */
export function createInfo({ id, label, title, sections, buttonText = 'i', buttonClass = '' }) {
  const panel = document.createElement('div')
  panel.id = id
  panel.className = 'fach-info'
  panel.setAttribute('popover', 'auto')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', title)
  const heading = document.createElement('div')
  heading.className = 'fach-info-title'
  heading.textContent = title
  panel.append(heading)
  for (const [h, text] of sections) {
    const section = document.createElement('section')
    if (h) {
      const sh = document.createElement('h3')
      sh.textContent = h
      section.append(sh)
    }
    const p = document.createElement('p')
    p.textContent = text
    section.append(p)
    panel.append(section)
  }
  document.body.append(panel)

  const button = document.createElement('button')
  button.type = 'button'
  button.className = `fach-info-btn ${buttonClass}`.trim()
  button.textContent = buttonText
  button.title = label
  button.setAttribute('aria-label', label)
  button.setAttribute('aria-controls', id)

  let pinned = false
  const open = () => { if (!panel.matches(':popover-open')) panel.showPopover() }
  const close = () => { if (panel.matches(':popover-open')) panel.hidePopover() }
  button.addEventListener('mouseenter', open)
  button.addEventListener('mouseleave', () => { if (!pinned) close() })
  button.addEventListener('click', () => {
    pinned = !pinned || !panel.matches(':popover-open')
    if (pinned) open()
    else close()
    button.blur() // keep Space / Enter / arrows for the deck
  })
  panel.addEventListener('toggle', (e) => {
    if (e.newState === 'closed') pinned = false
    button.classList.toggle('is-open', e.newState === 'open')
  })
  return { button, panel }
}
