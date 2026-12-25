import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import {
  GITHUB_REPO,
  isCloudSessionId,
  QuiboCloudSessionSchema
} from '../../../shared/quibo/cloud-session'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const CloudSessionRecordSchema = lazyZodSchema(() =>
  QuiboCloudSessionSchema.omit({ live: true }).extend({
    /** Required here: a record with an unreadable repo is not one we wrote. */
    repo: z.string().regex(GITHUB_REPO).nullable(),
    /** The engine's run that waits for it; a relaunch takes the run over. */
    runId: z.string().optional()
  })
)

export type CloudSessionRecord = z.infer<typeof CloudSessionRecordSchema>

/** In the home folder, not the app's data folder, so launch scripts can write here without Quibo. */
export function cloudSessionsDir(): string {
  return join(homedir(), '.quibo', 'cloud-sessions')
}

async function readRecord(file: string): Promise<CloudSessionRecord | null> {
  try {
    return CloudSessionRecordSchema.parse(JSON.parse(await readFile(file, 'utf8')))
  } catch {
    return null
  }
}

export async function listCloudSessionRecords(
  dir = cloudSessionsDir()
): Promise<CloudSessionRecord[]> {
  const names = await readdir(dir).catch(() => [])
  const records = await Promise.all(
    names.filter((name) => name.endsWith('.json')).map((name) => readRecord(join(dir, name)))
  )
  return records
    .filter((record) => record !== null)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
}

export function readCloudSessionRecord(
  id: string,
  dir = cloudSessionsDir()
): Promise<CloudSessionRecord | null> {
  return isCloudSessionId(id) ? readRecord(join(dir, `${id}.json`)) : Promise.resolve(null)
}

/** Beside the record rather than in it: records go to every window, and this can be long. */
export async function saveCloudSessionPrompt(
  id: string,
  prompt: string,
  dir = cloudSessionsDir()
): Promise<void> {
  await writeFile(join(dir, `${id}.prompt.txt`), prompt, { mode: 0o600 })
}

export function readCloudSessionPrompt(
  id: string,
  dir = cloudSessionsDir()
): Promise<string | null> {
  return readFile(join(dir, `${id}.prompt.txt`), 'utf8').catch(() => null)
}

export async function saveCloudSessionRecord(
  record: CloudSessionRecord,
  dir = cloudSessionsDir()
): Promise<void> {
  const file = join(dir, `${CloudSessionRecordSchema.parse(record).id}.json`)
  const temporary = `${file}.${randomUUID()}.tmp`
  await mkdir(dir, { recursive: true })
  try {
    await writeFile(temporary, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
    await rename(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

/** Adds a session, or updates where it was launched from while keeping its known branch and PR. */
export async function registerCloudSession(
  session: Pick<CloudSessionRecord, 'id' | 'ticket' | 'projectPath' | 'repo'> &
    Partial<Pick<CloudSessionRecord, 'title' | 'org' | 'model' | 'reports' | 'runId'>>,
  dir = cloudSessionsDir()
): Promise<CloudSessionRecord> {
  if (!isCloudSessionId(session.id)) {
    throw new Error('Not a Claude cloud session id.')
  }
  const known = await readRecord(join(dir, `${session.id}.json`))
  const record: CloudSessionRecord = {
    recordedAt: new Date().toISOString(),
    status: 'unknown',
    branch: null,
    prNumber: null,
    ...known,
    ...session,
    ticket: session.ticket ?? known?.ticket ?? null
  }
  await saveCloudSessionRecord(record, dir)
  return record
}
