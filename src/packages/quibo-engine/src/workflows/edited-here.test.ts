import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { TEST_DSN_ENV, type Actor } from '../contracts'
import {
  createTemporaryDatabase,
  type TemporaryDatabase
} from '../db/__fixtures__/temporary-database'
import { saveChangedWorkflows } from '../dispatcher/saved-workflows'
import { createEngine, type Engine } from '../engine'

const owner: Actor = { kind: 'person', memberId: 'owner', machineId: null, role: 'owner' }
const skipped = !process.env[TEST_DSN_ENV]

let temp: TemporaryDatabase
let engine: Engine

beforeAll(async () => {
  if (skipped) {
    return
  }
  temp = await createTemporaryDatabase()
  await temp.db.migrate()
  await temp.db.query(`INSERT INTO members (id, name, role) VALUES ('owner', 'O', 'owner')`)
  await temp.db.query(`INSERT INTO projects (id, name) VALUES ('p', 'P')`)
  engine = createEngine({ dsn: temp.dsn, host: '127.0.0.1', port: 0, runner: 'fake', options: {} })
})

afterAll(() => temp?.drop())

const rules = { runner: { kind: 'any' as const }, requiredSecrets: [] }

it.skipIf(skipped)('keeps steps edited in Quibo until the file is wanted again', async () => {
  const org = await mkdtemp(join(tmpdir(), 'edited-here-'))
  try {
    await mkdir(join(org, 'workflows'))
    await mkdir(join(org, 'roles'))
    await writeFile(join(org, 'roles', 'worker.yaml'), 'role: worker\n')
    await writeFile(
      join(org, 'workflows', 'chore.yaml'),
      'name: chore\nsteps:\n  - { id: from-file, role: worker }\n'
    )
    const stepAfterLoading = async () => {
      await saveChangedWorkflows(engine, owner, { orgConfig: { org }, router: { rules: [] } })
      return (await engine.workflows.get(owner, 'chore')).steps[0].name
    }
    expect(await stepAfterLoading()).toBe('from-file')
    const steps = [{ name: 'from-app', needsApproval: false }]
    await engine.workflows.save(owner, { name: 'chore', steps, ...rules, editedHere: true })
    expect(await stepAfterLoading()).toBe('from-app')
    await engine.workflows.save(owner, { name: 'chore', steps, ...rules, editedHere: false })
    expect(await stepAfterLoading()).toBe('from-file')
  } finally {
    await rm(org, { recursive: true, force: true })
  }
})

it.skipIf(skipped)(
  'starts new tickets by the switch of their workflow, else by Auto-start',
  async () => {
    const workflow = { name: 'own', steps: [{ name: 'run', needsApproval: false }], ...rules }
    const waits = async (workflowName?: string) =>
      (await engine.tickets.create(owner, { projectId: 'p', title: 'x', workflowName }))
        .awaitingLaunch
    await engine.workflows.save(owner, workflow)
    expect(await waits('own')).toBe(true)
    await engine.workflows.save(owner, { ...workflow, autoStart: true })
    // A save that does not name the switch leaves it.
    await engine.workflows.save(owner, workflow)
    expect([await waits('own'), await waits()]).toEqual([false, true])
    await engine.autoStart.set(owner, true)
    await engine.workflows.save(owner, { ...workflow, autoStart: false })
    expect([await waits('own'), await waits()]).toEqual([true, false])
    await engine.workflows.save(owner, { ...workflow, autoStart: null })
    expect(await waits('own')).toBe(false)
  }
)
