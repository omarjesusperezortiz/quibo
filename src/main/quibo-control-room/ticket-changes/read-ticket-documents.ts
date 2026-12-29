import { open, readdir, realpath } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { sortTicketDocuments, type QuiboTicketDocuments } from '../../../shared/quibo/ticket-spec'
import type { QuiboGetTicketDocumentsArgs } from '../../../shared/rpc-contract/quibo/control-room-params'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024
const MAX_DOCUMENTS = 60
const DOCUMENT = /^[^.].*\.(md|html?)$/i
/** What the agents were asked, one level below the ticket's folder. */
const BRIEFS = 'briefs'

const link = () => z.string().nullish().catch(null)
const StateSchema = lazyZodSchema(() =>
  z.object({
    links: z.object({ decisionPage: link(), specPage: link() }).nullish().catch(null)
  })
)

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')

function httpsUrl(value: string | null | undefined): string | null {
  const url = value && URL.canParse(value) ? new URL(value) : null
  return url?.protocol === 'https:' && !url.username && !url.password ? url.href : null
}

/** Refuses a link, so a document can only be a file that is really in the folder. */
async function readInside(
  folder: string,
  name: string
): Promise<{ content: string; modifiedAt: string }> {
  const path = join(folder, name)
  if ((await realpath(path)) !== path) {
    throw new Error('This document is a link to another place.')
  }
  const file = await open(path, 'r')
  try {
    const stats = await file.stat()
    if (!stats.isFile() || stats.size > MAX_DOCUMENT_BYTES) {
      throw new Error('This document is too large to show.')
    }
    return { content: await file.readFile('utf8'), modifiedAt: stats.mtime.toISOString() }
  } finally {
    await file.close()
  }
}

async function documentsIn(folder: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(join(folder, prefix), { withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && DOCUMENT.test(entry.name))
    .map((entry) => `${prefix}${entry.name}`)
}

/** What agents wrote for a ticket outside its repository. Only documents in a folder named after it. */
export async function getQuiboTicketDocuments({
  folder: named,
  key,
  name
}: QuiboGetTicketDocumentsArgs): Promise<QuiboTicketDocuments> {
  try {
    const folder = await realpath(named)
    if (basename(folder) !== key) {
      return { status: 'none' }
    }
    const [own, briefs, state] = await Promise.all([
      documentsIn(folder),
      documentsIn(folder, `${BRIEFS}/`).catch(() => []),
      readInside(folder, 'state.json')
        .then(({ content }) => StateSchema.parse(JSON.parse(content)))
        .catch(() => null)
    ])
    const names = sortTicketDocuments([...own, ...briefs]).slice(0, MAX_DOCUMENTS)
    const wanted = names.find((known) => known === name) ?? names[0]
    return {
      status: 'ready',
      names,
      document: wanted ? { name: wanted, ...(await readInside(folder, wanted)) } : null,
      pageUrl: httpsUrl(state?.links?.decisionPage) ?? httpsUrl(state?.links?.specPage)
    }
  } catch (error) {
    return isMissing(error)
      ? { status: 'none' }
      : { status: 'unavailable', error: error instanceof Error ? error.message : String(error) }
  }
}
