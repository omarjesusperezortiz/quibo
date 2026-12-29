import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type { QuiboBotOrganisations } from '../../shared/quibo/bot-organisations'
import type { QuiboSetBotOrganisationsArgs } from '../../shared/rpc-contract/quibo/bot-organisation-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

const defaultFile = (): string =>
  join(getAppEnvironment().getPath('userData'), 'quibo-bot-organisations.json')
const stored = lazyZodSchema(() => z.record(z.string(), z.string()))

const unavailable = (error: unknown): QuiboBotOrganisations => ({
  status: 'unavailable',
  error: error instanceof Error ? error.message : String(error)
})

async function read(file: string): Promise<Record<string, string>> {
  try {
    return stored.parse(JSON.parse(await readFile(file, 'utf8')))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return {}
    }
    // Why: a file that cannot be read must not be overwritten with only the newest choice.
    throw error
  }
}

export async function getQuiboBotOrganisations(
  file = defaultFile()
): Promise<QuiboBotOrganisations> {
  try {
    return { status: 'ready', organisations: await read(file) }
  } catch (error) {
    return unavailable(error)
  }
}

let lastWrite: Promise<unknown> = Promise.resolve()

/** One write at a time, so that two windows never lose each other's choice. */
export function setQuiboBotOrganisations(
  { organisations: changes }: QuiboSetBotOrganisationsArgs,
  file = defaultFile()
): Promise<QuiboBotOrganisations> {
  const write = lastWrite.then(async (): Promise<QuiboBotOrganisations> => {
    const temporary = `${file}.${randomUUID()}.tmp`
    try {
      const organisations = { ...(await read(file)), ...changes }
      await mkdir(dirname(file), { recursive: true })
      await writeFile(temporary, JSON.stringify(organisations, null, 2), { mode: 0o600 })
      await rename(temporary, file)
      return { status: 'ready', organisations }
    } catch (error) {
      await rm(temporary, { force: true })
      return unavailable(error)
    }
  })
  lastWrite = write
  return write
}
