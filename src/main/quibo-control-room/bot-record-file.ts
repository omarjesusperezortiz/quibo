import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

const stored = lazyZodSchema(() => z.record(z.string(), z.string()))

/** One text for each bot of this computer, by the bot's id; none while the file does not exist. */
export async function readBotRecord(file: string): Promise<Record<string, string>> {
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

let lastWrite: Promise<unknown> = Promise.resolve()

/** One write at a time, so that two windows never lose each other's choice. */
export function changeBotRecord(
  file: string,
  changes: Readonly<Record<string, string>>
): Promise<Record<string, string>> {
  const write = lastWrite.then(async () => {
    const temporary = `${file}.${randomUUID()}.tmp`
    try {
      const next = { ...(await readBotRecord(file)), ...changes }
      await mkdir(dirname(file), { recursive: true })
      await writeFile(temporary, JSON.stringify(next, null, 2), { mode: 0o600 })
      await rename(temporary, file)
      return next
    } catch (error) {
      await rm(temporary, { force: true })
      throw error
    }
  })
  lastWrite = write.catch(() => undefined)
  return write
}
