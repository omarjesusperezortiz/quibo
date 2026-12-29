// What every check uses: its results, and the way to open a section.
import {
  buildClickExpression,
  buildScreenPendingExpression
} from '../../../config/scripts/quibo-cdp-smoke.mjs'
import { waitUntilReady } from '../../../config/scripts/quibo-cdp-smoke-ready.mjs'

export const pass = (detail) => ({ status: 'pass', detail })
export const fail = (detail) => ({ status: 'fail', detail })
export const skip = (detail) => ({ status: 'skip', detail })

/** Resolves to null once the section is on screen with its data, otherwise to what is pending. */
export async function openSection(page, id, view, timeoutMs) {
  // Automations stands under More, which may be closed.
  const step = { kind: 'nav', id, view, more: id === 'automations' }
  if (!(await page.evaluate(buildClickExpression(step)))) {
    return `${id} button not found`
  }
  return waitUntilReady(() => page.evaluate(buildScreenPendingExpression(step)), timeoutMs)
}

export const isThisComputer = (page) =>
  page.evaluate(() =>
    Boolean(
      document
        .querySelector('[data-testid="quibo-computer-switcher"]')
        ?.textContent.endsWith('· Local')
    )
  )

/** Only for calls that read. */
export async function callThisComputer(page, method, params) {
  const reply = await page.evaluate((call) => window.api.runtime.call(call), { method, params })
  if (reply.ok === false) {
    throw new Error(`${method}: ${reply.error?.message ?? 'no answer'}`)
  }
  return reply.result
}

/** This computer's organisations, the selected one first. */
export async function listSelectableOrgs(page) {
  const tiles = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="quibo-org-tile-"]')].map((node) => ({
      id: node.dataset.testid.replace('quibo-org-tile-', ''),
      selected: node.getAttribute('aria-current') === 'true'
    }))
  )
  const orgs = await callThisComputer(page, 'quibo.listOrgs')
  return tiles
    .toSorted((a, b) => Number(b.selected) - Number(a.selected))
    .flatMap(({ id, selected }) =>
      orgs.filter((org) => org.id === id).map((org) => ({ ...org, selected }))
    )
}

/** Null when another computer or none of its organisations is selected. */
export async function selectedOrg(page) {
  if (!(await isThisComputer(page))) {
    return null
  }
  return (await listSelectableOrgs(page)).find(({ selected }) => selected) ?? null
}
