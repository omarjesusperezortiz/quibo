import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createQuiboOrganisation } from './create-organisation'

let home: string
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'create & organisation-'))
})
afterEach(() => rm(home, { recursive: true, force: true }))

async function installEngine(script: string, current = true): Promise<void> {
  const agents = join(home, 'Library', 'LaunchAgents')
  await mkdir(agents, { recursive: true })
  const entryPoint = join(home, 'main.js')
  await writeFile(entryPoint, script)
  if (current) {
    await writeFile(join(home, 'create-organisation.js'), '')
  }
  const args = [process.execPath, entryPoint.replaceAll('&', '&amp;'), 'run']
  // As the engine's launchAgentPlist writes it.
  const plist = `<dict>
  <key>ProgramArguments</key>
  <array>
    ${args.map((arg) => `<string>${arg}</string>`).join('\n    ')}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/engine/bin</string>
  </dict>
</dict>`
  await writeFile(join(agents, 'com.quibo.engine.plist'), plist)
}

it('runs the installed engine with the PATH of its service', async () => {
  await installEngine(
    `console.log('a note'); console.log(JSON.stringify({ url: process.argv.slice(2).join(' '), tokenFile: process.env.PATH }))`
  )
  expect(await createQuiboOrganisation({ name: '--label x' }, home)).toEqual({
    status: 'created',
    engineUrl: 'create-organisation --name=--label x',
    engineTokenFile: '/engine/bin'
  })
})

it('says why it could not, and what is missing', async () => {
  expect(await createQuiboOrganisation({ name: 'Acme' }, home)).toEqual({ status: 'no-engine' })
  await installEngine('', false)
  expect(await createQuiboOrganisation({ name: 'Acme' }, home)).toEqual({ status: 'needs-update' })
  await installEngine(`console.error('PostgreSQL is off'); process.exitCode = 1`)
  expect(await createQuiboOrganisation({ name: 'Acme' }, home)).toEqual({
    status: 'failed',
    error: 'PostgreSQL is off'
  })
})
