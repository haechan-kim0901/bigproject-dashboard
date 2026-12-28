import { captureFocus, collectDrafts, isDirty, restoreDrafts, restoreFocus } from './drafts.js'

const TYPING_IDLE_MS = 10_000
const FLUSH_DELAY_MS = 60
const FLUSH_EVERY_MS = 5_000

// 입력이나 누르기를 방해하지 않는 때를 골라 화면을 다시 그린다.
export const createPainter = (root, draw) => {
  let pending = false
  let composing = false
  let pressing = false
  let lastInput = -Infinity

  const typingNow = () => {
    const node = document.activeElement
    if (!root.contains(node) || !node.matches('input:not([type=checkbox]), textarea, select')) return false
    return performance.now() - lastInput < TYPING_IDLE_MS
  }

  const mustWait = (own) => {
    if (composing || pressing) return true
    if (!own) return typingNow()
    const node = document.activeElement
    return typingNow() && 'key' in node.dataset && isDirty(node)
  }

  const paintNow = () => {
    pending = false
    const focus = captureFocus(root)
    const { scrollX, scrollY } = window
    collectDrafts(root)
    draw()
    restoreDrafts(root)
    restoreFocus(root, focus)
    window.scrollTo(scrollX, scrollY)
  }

  const request = ({ own = false } = {}) => {
    if (mustWait(own)) pending = true
    else paintNow()
  }

  const flushSoon = () => setTimeout(() => { if (pending) request() }, FLUSH_DELAY_MS)
  const touch = () => { lastInput = performance.now() }

  root.addEventListener('compositionstart', () => { composing = true })
  root.addEventListener('compositionend', () => { composing = false; flushSoon() })
  root.addEventListener('focusin', touch)
  root.addEventListener('input', touch)
  root.addEventListener('keydown', touch)
  root.addEventListener('focusout', () => { composing = false; flushSoon() })
  root.addEventListener('pointerdown', () => { pressing = true; touch() })
  for (const name of ['pointerup', 'pointercancel']) {
    window.addEventListener(name, () => setTimeout(() => { pressing = false; if (pending) request() }, FLUSH_DELAY_MS))
  }
  window.addEventListener('blur', () => { pressing = false })
  setInterval(() => { if (pending) request() }, FLUSH_EVERY_MS)

  return { request, paintNow }
}
