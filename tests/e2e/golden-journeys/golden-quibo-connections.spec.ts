import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@stablyai/playwright-test'
import { createRestartSession } from '../desktop/electron-fixtures/orca-restart'

const SSH_CONFIG = `Host github.com
  User git

Host work-git
  HostName gitlab.com
  User git

Host colima
  HostName 127.0.0.1
  Port 1
  User me

Host tunnel
  HostName 127.0.0.1
  Port 1
  User me
`

// A window without the focus reads Notion every four minutes.
const UNFOCUSED_REFRESH_MS = 5 * 60_000

test('Notion and SSH connections: saved database, cards read again, no Git host as a computer @golden', async () => {
  const testInfo = test.info()
  // Dynamic: Playwright compiles static imports to CommonJS, where import.meta fails.
  const { startSmokeEngine, writeSmokeProfile } =
    await import('../../../config/scripts/quibo-cdp-smoke-engine.mjs')
  const { startSmokeComputer } =
    await import('../../../config/scripts/quibo-cdp-smoke-computer.mjs')
  const engine = await startSmokeEngine(0)
  const computer = await startSmokeComputer({ notion: true })
  const control = (action: string) =>
    fetch(computer.environment.endpoints[0].endpoint.replace('ws:', 'http:') + action, {
      method: 'POST'
    })
  const session = createRestartSession(testInfo, { ORCA_BACKGROUND_LAUNCH: '1' })
  let app: Awaited<ReturnType<typeof session.launch>>['app'] | undefined
  try {
    const address = engine.address()
    if (!address || typeof address === 'string') {
      throw new Error('The smoke engine has no TCP port')
    }
    writeSmokeProfile(session.userDataDir, address.port, [computer.environment])
    const sshDir = path.join(session.userDataDir, 'home', '.ssh')
    mkdirSync(sshDir, { recursive: true, mode: 0o700 })
    writeFileSync(path.join(sshDir, 'config'), SSH_CONFIG, { mode: 0o600 })
    const launched = await session.launch()
    app = launched.app
    const { page } = launched
    await page.setViewportSize({ width: 1400, height: 900 })
    const rail = page.locator('[data-quibo-org-rail]')
    await expect(rail).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 })

    await test.step('Automations checks a server, but no Git host or container VM', async () => {
      await page.getByTestId('quibo-nav-more').click()
      await page.getByTestId('quibo-nav-automations').click()
      const unchecked = page.locator('[data-external-managers="unchecked"]')
      await expect(unchecked).toContainText("Couldn't check tunnel", { timeout: 60_000 })
    })

    const tasks = page.getByTestId('quibo-tasks-view')
    const card = (name: string) => tasks.getByRole('button', { name })
    const statusBar = page.locator('[data-quibo-status-bar]')

    await test.step('A computer with Notion lists its cards and says synced', async () => {
      await page.getByTestId('quibo-computer-switcher').click()
      await page.getByTestId('quibo-computer-option-smoke-mini').click()
      // From here on the page's timers only move with the test.
      await page.clock.install()
      await page.getByTestId('quibo-nav-tasks').click()
      await expect(card('Draft the smoke newsletter')).toBeVisible({ timeout: 30_000 })
      await expect(statusBar).toContainText('Notion synced')
    })

    await test.step('A card added in Notion shows up without Refresh', async () => {
      await control('/notion-add-card')
      await page.clock.fastForward(UNFOCUSED_REFRESH_MS)
      await expect(card('Added in Notion itself')).toBeVisible()
      await expect(statusBar).toContainText('Notion synced')
    })

    await test.step('A failed read keeps the cards and no longer says synced', async () => {
      await control('/notion-fail')
      await page.clock.fastForward(UNFOCUSED_REFRESH_MS)
      await expect(statusBar).toContainText('Notion connected')
      await expect(card('Added in Notion itself')).toBeVisible()
    })

    await test.step('Integrations names the saved database before Notion lists any', async () => {
      await page.getByTestId('quibo-org-menu').click()
      await page.getByRole('menuitem', { name: 'Org settings' }).click()
      const settings = page.getByTestId('quibo-settings-window')
      await settings.getByTestId('quibo-org-page-integrations').click()
      await expect(settings.getByTestId('quibo-org-page').getByRole('combobox').first()).toHaveText(
        'Smoke Sprint Board'
      )
    })
  } finally {
    await session.dispose(app)
    await computer.close()
    engine.closeAllConnections()
    await new Promise((resolve) => engine.close(resolve))
  }
})
