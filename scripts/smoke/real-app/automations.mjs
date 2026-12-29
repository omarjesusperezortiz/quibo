// Q-558: Automations must not list a Git host or a container VM of ~/.ssh/config as a computer it could not check.
import { sleep } from '../../../config/scripts/quibo-cdp-smoke-ready.mjs'
import { fail, openSection, pass, skip } from './check-helpers.mjs'

const AUTOMATIONS_VIEW = '[data-rail-page]'
// A host that refuses the probe is named within this time.
const PROBE_MS = 15_000
const GIT_HOSTS = [
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'codeberg.org',
  'dev.azure.com',
  'visualstudio.com'
]
const LOOPBACK = ['127.0.0.1', 'localhost', '::1']

function isNoComputer({ source, host, configHost, label }) {
  const address = host.trim().toLowerCase()
  return (
    source === 'ssh-config' &&
    (GIT_HOSTS.some((name) => address === name || address.endsWith(`.${name}`)) ||
      (LOOPBACK.includes(address) && /^(colima|lima)(-|$)/.test(configHost ?? label)))
  )
}

// The line's tooltip names every host, also when its text only counts them.
const readUncheckedHosts = () =>
  document.querySelector('[data-external-managers="unchecked"] [title]')?.title ?? ''

export async function checkAutomations({ page, timeoutMs }) {
  const targets = await page.evaluate(() => window.api.ssh.listTargets())
  const names = targets.filter(isNoComputer).map(({ label }) => label)
  if (names.length === 0) {
    return skip('~/.ssh/config has no Git host or container VM')
  }
  const pending = await openSection(page, 'automations', AUTOMATIONS_VIEW, timeoutMs)
  if (pending) {
    return fail(pending)
  }
  const until = Date.now() + PROBE_MS
  while (Date.now() < until) {
    const text = await page.evaluate(readUncheckedHosts)
    const wrong = names.filter((name) =>
      text
        .split('\n')
        .some((line) => line.startsWith(`${name}:`) || line.endsWith(` ${name}`) || line === name)
    )
    if (wrong.length > 0) {
      return fail(`says it could not check ${wrong.join(', ')}, which cannot run anything`)
    }
    await sleep(250)
  }
  return pass(`${names.length} Git host(s) or VM(s) of ~/.ssh/config left out`)
}
