import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Client } from 'pg'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PROTOCOL_HEADER, PROTOCOL_VERSION } from '../api/protocol'
import { TEST_DSN_ENV } from '../contracts'
import { createOrganisation, organisationSlug, type NewService } from './create-organisation'
import { ENV_KEYS, readEnvFile } from './env-file'
import { servicePaths } from './paths'
import { runService, type RunningService } from './run-service'

const adminDsn = process.env[TEST_DSN_ENV] ?? ''

it('makes a name that files, services and databases take', () => {
  expect(organisationSlug('  Café Olé & Söhne! ')).toBe('cafe-ole-sohne')
  expect(organisationSlug('../../etc')).toBe('etc')
  expect(organisationSlug('你好')).toBe('')
})

describe.skipIf(!adminDsn)('creating an organisation', () => {
  const name = `Test ${process.pid}`
  const database = `quibo_test_${process.pid}`
  let home: string
  let running: RunningService | undefined

  const folder = () =>
    path.join(path.dirname(servicePaths(home).envFile), 'organisations', `test-${process.pid}`)

  const admin = async (sql: string): Promise<unknown[]> => {
    const client = new Client({ connectionString: adminDsn })
    await client.connect()
    try {
      return (await client.query(sql)).rows
    } finally {
      await client.end()
    }
  }
  const made = () =>
    admin(
      `SELECT datname FROM pg_database WHERE datname = '${database}'
       UNION ALL SELECT rolname FROM pg_roles WHERE rolname = '${database}'`
    )
  const start = async (service: NewService): Promise<void> => {
    running = await runService({ envFile: service.envFile })
  }
  const stop = async (): Promise<void> => {
    await running?.stop()
    running = undefined
  }
  const create = (startService = start) =>
    createOrganisation({
      name,
      home,
      adminDsn,
      settings: { [ENV_KEYS.runner]: 'fake' },
      startService,
      stopService: stop
    })

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'quibo-create-'))
  })
  afterEach(async () => {
    await stop()
    await admin(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`)
    await admin(`DROP ROLE IF EXISTS ${database}`)
    fs.rmSync(home, { recursive: true, force: true })
  })

  it('starts an engine of its own that answers its token, and refuses the name twice', async () => {
    const { url, tokenFile } = await create()
    const token = fs.readFileSync(tokenFile, 'utf8').trim()
    const answer = await fetch(`${url}/connect`, {
      headers: { authorization: `Bearer ${token}`, [PROTOCOL_HEADER]: String(PROTOCOL_VERSION) }
    })
    expect(answer.ok).toBe(true)
    const { [ENV_KEYS.dsn]: dsn } = readEnvFile(path.join(folder(), 'engine.env'))
    expect(new URL(dsn).username).toBe(database)

    await expect(create()).rejects.toThrow('already an organisation')
    expect(await made()).toHaveLength(2)
  })

  it('leaves nothing behind when the engine does not start', async () => {
    const failing = () => Promise.reject(new Error('launchd refused'))
    await expect(create(failing)).rejects.toThrow('launchd refused')
    expect(await made()).toEqual([])
    expect(fs.existsSync(folder())).toBe(false)
    expect(fs.readdirSync(home)).toEqual(['Library'])
  })
})
