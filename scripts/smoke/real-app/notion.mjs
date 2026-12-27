// Q-557 and Q-567: Integrations names the saved database, and the status bar says "Notion synced" once Notion was read.
import { waitUntilReady } from '../../../config/scripts/quibo-cdp-smoke-ready.mjs'
import { settingsStepExpressions } from '../../../config/scripts/quibo-cdp-smoke-settings-steps.mjs'
import {
  callThisComputer,
  fail,
  isThisComputer,
  listSelectableOrgs,
  pass,
  skip
} from './check-helpers.mjs'

const SETTINGS = '[data-testid="quibo-settings-window"]'
const READING = 'Checking…'
const SYNCED = 'Notion synced'
const NO_NOTION = 'no organisation of this computer has its own Notion connection'

/** Selects the first organisation with a Notion connection of its own; null when there is none. */
async function selectNotionOrg(page) {
  if (!(await isThisComputer(page))) {
    return null
  }
  for (const { id, stableId } of await listSelectableOrgs(page)) {
    if (!stableId) {
      continue
    }
    const params = { organisationId: stableId }
    const status = await callThisComputer(page, 'notion.status', params)
    if (status.connected && status.scope === 'own') {
      await page.evaluate(
        (tile) => document.querySelector(`[data-testid="quibo-org-tile-${tile}"]`)?.click(),
        id
      )
      return params
    }
  }
  return null
}

async function runSettingsStep(page, step, timeoutMs) {
  const { targetPending, click, screenPending } = settingsStepExpressions(step)
  const missing = await waitUntilReady(() => page.evaluate(targetPending), timeoutMs)
  if (missing) {
    return missing
  }
  return (await page.evaluate(click))
    ? waitUntilReady(() => page.evaluate(screenPending), timeoutMs)
    : `${step.name} did not open`
}

const readPicker = (settings) =>
  document
    .querySelector(`${settings} [data-testid="quibo-org-page"] [role="combobox"]`)
    ?.textContent.trim() ?? null

const readStatusBar = () => document.querySelector('[data-quibo-status-bar]')?.innerText ?? ''

export async function checkIntegrations({ page, timeoutMs }) {
  const params = await selectNotionOrg(page)
  if (!params) {
    return skip(NO_NOTION)
  }
  const { default: saved } = await callThisComputer(page, 'notion.getTaskMappings', params)
  if (!saved) {
    return skip('that organisation has no Notion database saved')
  }
  const steps = [
    { name: 'Settings', kind: 'settings', id: 'general', text: '' },
    { name: 'Integrations', kind: 'org-page', id: 'integrations', text: 'Notion' }
  ]
  let wrong = null
  for (const step of steps) {
    wrong ??= await runSettingsStep(page, step, timeoutMs)
  }
  // Anything else on the way is the fault, also when Notion's list corrects it seconds later.
  let misleading = null
  wrong ??= await waitUntilReady(async () => {
    const shown = await page.evaluate(readPicker, SETTINGS)
    if (shown && shown !== READING && shown !== saved.dataSourceName) {
      misleading = `showed “${shown}” while another database is saved`
    }
    return misleading || shown === saved.dataSourceName ? null : 'the saved database is not shown'
  }, timeoutMs)
  wrong ??= misleading
  await runSettingsStep(page, { name: 'Close', kind: 'close-settings' }, timeoutMs)
  return wrong ? fail(wrong) : pass('the saved Notion database is shown')
}

export async function checkNotionSynced({ page, timeoutMs }) {
  const params = await selectNotionOrg(page)
  if (!params) {
    return skip(NO_NOTION)
  }
  const reply = await callThisComputer(page, 'notion.listTasks', { repoId: null, ...params })
  if (!reply.ok) {
    // The app may have read it just before, so what it says now proves nothing.
    return skip(`Notion cannot be read right now: ${reply.error}`)
  }
  const wrong = await waitUntilReady(
    async () =>
      (await page.evaluate(readStatusBar)).includes(SYNCED)
        ? null
        : `Notion can be read, but the status bar does not say “${SYNCED}”`,
    timeoutMs
  )
  return wrong ? fail(wrong) : pass(`“${SYNCED}”, and Notion can be read`)
}
