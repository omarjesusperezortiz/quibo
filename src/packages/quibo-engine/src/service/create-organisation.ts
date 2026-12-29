import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from 'pg'
import { CONNECT_PATH, PROTOCOL_HEADER, PROTOCOL_VERSION } from '../api/protocol'
import { EngineError } from '../contracts'
import {
  DEFAULT_PORT,
  ENV_KEYS,
  readEnvFile,
  writeEnvFile,
  writeOwnerOnlyFile,
  type ServiceEnv
} from './env-file'
import { SERVICE_LABEL, servicePaths } from './paths'

const START_TIMEOUT_MS = 60_000
const PORT_ATTEMPTS = 100

export type NewOrganisation = { name: string; url: string; tokenFile: string }
export type NewService = { label: string; envFile: string; logFile: string }

export type CreateOrganisationOptions = {
  name: string
  home?: string
  /** A login that may create databases and logins. Default: this OS user, where the engine's is. */
  adminDsn?: string
  /** For the new engine's env file, such as the runner. */
  settings?: ServiceEnv
  startService: (service: NewService) => Promise<void>
  stopService: (service: NewService) => Promise<void>
}

/** Letters, digits and dashes, for names of files, services and databases. */
export const organisationSlug = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')

/** Beside the database of the engine that is already here, without its password. */
function adminDsnBeside(home: string): string {
  const { envFile } = servicePaths(home)
  const url = new URL(
    fs.existsSync(envFile)
      ? readEnvFile(envFile)[ENV_KEYS.dsn]
      : 'postgres://127.0.0.1:5432/postgres'
  )
  url.username = encodeURIComponent(os.userInfo().username)
  url.password = ''
  url.pathname = '/postgres'
  return url.toString()
}

const isFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
      server.close(() => resolve(true))
    })
  })

/** An engine that is stopped now still owns its port, so the other env files count too. */
async function freePort(folder: string): Promise<number> {
  const files = fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => path.basename(file) === 'engine.env')
  const taken = new Set(
    files.map((file) => Number(readEnvFile(path.join(folder, file))[ENV_KEYS.port] ?? DEFAULT_PORT))
  )
  for (let port = DEFAULT_PORT; port < DEFAULT_PORT + PORT_ATTEMPTS; port++) {
    if (!taken.has(port) && (await isFree(port))) {
      return port
    }
  }
  throw new EngineError('invalid', 'No free port was found for the new engine')
}

async function waitUntilItAnswers(url: string, envFile: string): Promise<string> {
  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    const token = readEnvFile(envFile)[ENV_KEYS.token]
    const answered =
      token !== undefined &&
      (await fetch(`${url}${CONNECT_PATH}`, {
        headers: { authorization: `Bearer ${token}`, [PROTOCOL_HEADER]: String(PROTOCOL_VERSION) },
        signal: AbortSignal.timeout(5000)
      }).then(
        (response) => response.ok,
        () => false
      ))
    if (answered) {
      return token
    }
    await delay(300)
  }
  throw new EngineError('invalid', 'The new engine did not start')
}

/**
 * A new organisation on this computer: its own database, login, engine and token. What it made is
 * removed again when a later step fails.
 */
export async function createOrganisation({
  name,
  home = os.homedir(),
  adminDsn = adminDsnBeside(home),
  settings = {},
  startService,
  stopService
}: CreateOrganisationOptions): Promise<NewOrganisation> {
  const slug = organisationSlug(name)
  if (!slug) {
    throw new EngineError('invalid', 'The name needs a letter or a digit')
  }
  const base = path.dirname(servicePaths(home).envFile)
  const folder = path.join(base, 'organisations', slug)
  // Named so that the engine keeps it right when it changes its token.
  const tokenFile = path.join(home, `.quibo-engine-${slug}-token`)
  const existing = [folder, tokenFile].find((file) => fs.existsSync(file))
  if (existing) {
    throw new EngineError('invalid', `There is already an organisation in ${existing}`)
  }
  const service: NewService = {
    label: `${SERVICE_LABEL}.${slug}`,
    envFile: path.join(folder, 'engine.env'),
    logFile: path.join(path.dirname(servicePaths(home).logFile), `${slug}.log`)
  }
  // Only letters, digits and underscores, so it needs no quoting.
  const database = `quibo_${slug.replaceAll('-', '_')}`
  const password = randomBytes(24).toString('hex')
  const undo: (() => Promise<unknown> | void)[] = []
  const admin = new Client({ connectionString: adminDsn })
  try {
    await admin.connect()
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new EngineError('invalid', `PostgreSQL did not let this user in: ${reason}`)
  }
  try {
    const { rows } = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1 UNION ALL SELECT 1 FROM pg_roles WHERE rolname = $1',
      [database]
    )
    if (rows.length > 0) {
      throw new EngineError('invalid', `PostgreSQL already has ${database}`)
    }
    await admin.query(`CREATE ROLE ${database} LOGIN CREATEROLE PASSWORD '${password}'`)
    undo.unshift(() => admin.query(`DROP ROLE ${database}`))
    await admin.query(`CREATE DATABASE ${database} OWNER ${database}`)
    undo.unshift(() => admin.query(`DROP DATABASE ${database} WITH (FORCE)`))
    // Other organisations' logins must not be able to open it.
    await admin.query(`REVOKE CONNECT, TEMPORARY ON DATABASE ${database} FROM PUBLIC`)

    const dsn = new URL(adminDsn)
    dsn.username = database
    dsn.password = password
    dsn.pathname = `/${database}`
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 })
    undo.unshift(() => fs.rmSync(folder, { recursive: true, force: true }))
    const port = await freePort(base)
    writeEnvFile(service.envFile, {
      ...settings,
      [ENV_KEYS.dsn]: dsn.toString(),
      [ENV_KEYS.port]: String(port)
    })
    undo.unshift(() => stopService(service))
    await startService(service)
    const url = `http://127.0.0.1:${port}`
    const token = await waitUntilItAnswers(url, service.envFile)
    writeOwnerOnlyFile(tokenFile, `${token}\n`)
    return { name, url, tokenFile }
  } catch (error) {
    for (const step of undo) {
      try {
        await step()
      } catch (failure) {
        console.error('Could not undo a step', failure)
      }
    }
    throw error
  } finally {
    await admin.end()
  }
}
