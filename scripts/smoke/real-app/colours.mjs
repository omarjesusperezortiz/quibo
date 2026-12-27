// Q-576: faint text is readable, and states that mean something else have another colour.
import { waitUntilReady } from '../../../config/scripts/quibo-cdp-smoke-ready.mjs'
import { fail, openSection, pass } from './check-helpers.mjs'

const TASKS_VIEW = '[data-testid="quibo-tasks-view"]'
const MIN_CONTRAST = 4.5

/** The colours on screen, with the background each faint text stands on. */
function readColours() {
  const rgb = (value) => value.match(/[\d.]+/g).map(Number)
  const background = (node) => {
    for (let at = node; at; at = at.parentElement) {
      const [red, green, blue, alpha = 1] = rgb(getComputedStyle(at).backgroundColor)
      if (alpha === 1) {
        return [red, green, blue]
      }
    }
    return [255, 255, 255]
  }
  const faint = getComputedStyle(document.querySelector('[data-quibo-status-bar]')).color
  const texts = [...document.querySelectorAll('[data-quibo-shell] *')].filter(
    (node) =>
      [...node.childNodes].some((child) => child.nodeType === 3 && child.data.trim()) &&
      node.checkVisibility() &&
      getComputedStyle(node).color === faint
  )
  return {
    faint: rgb(faint),
    behindFaint: texts.map(background),
    tones: [...document.querySelectorAll('[data-state-tone]')]
      .filter((node) => node.checkVisibility())
      .map((node) => [node.dataset.stateTone, getComputedStyle(node).color])
  }
}

function luminance(rgb) {
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

export async function checkColours({ page, timeoutMs }) {
  const pending = await openSection(page, 'tasks', TASKS_VIEW, timeoutMs)
  if (pending) {
    return fail(pending)
  }
  let colours
  await waitUntilReady(async () => {
    colours = await page.evaluate(readColours)
    return colours.tones.length > 0 ? null : 'no state on screen'
  }, 2_000)
  const { faint, behindFaint, tones } = colours
  if (behindFaint.length === 0) {
    return fail('no faint text found on Tasks')
  }
  const lowest = Math.min(...behindFaint.map((behind) => contrast(faint, behind)))
  if (lowest < MIN_CONTRAST) {
    return fail(`faint text has a contrast of ${lowest.toFixed(1)}:1, below ${MIN_CONTRAST}:1`)
  }
  const byTone = new Map(tones)
  if (new Set(byTone.values()).size < byTone.size) {
    return fail(`these states share a colour: ${[...byTone.keys()].join(', ')}`)
  }
  return pass(`faint text ${lowest.toFixed(1)}:1; ${byTone.size} state colour(s) on Tasks`)
}
