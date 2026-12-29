import { open, readdir, realpath } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { z } from 'zod'
import {
  OPENSPEC_PREFIX,
  sortTicketDocuments,
  type QuiboTicketDocuments
} from '../../../shared/quibo/ticket-spec'
import type { QuiboGetTicketDocumentsArgs } from '../../../shared/rpc-contract/quibo/control-room-params'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024
const MAX_DOCUMENTS = 60
const DOCUMENT = /^[^.].*\.(md|html?)$/i
/** What the agents were asked, one level below the ticket's folder. */
const BRIEFS = 'briefs'
/** Where the other tool puts the folders of finished tickets, beside the ones at work. */
const FINISHED = new Set(['_done', '_archive'])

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

type Place = { folder: string; names: string[] }

async function ticketPlace(named: string, key: string): Promise<Place | null> {
  const folder = await realpath(named)
  return basename(folder) === key
    ? {
        folder,
        names: [
          ...(await documentsIn(folder)),
          ...(await documentsIn(folder, `${BRIEFS}/`).catch(() => []))
        ]
      }
    : null
}

/** The OpenSpec change named after the ticket, in the project that holds the folder of tickets. */
async function changePlace(named: string, key: string): Promise<Place | null> {
  const parent = dirname(named)
  const project = dirname(FINISHED.has(basename(parent)) ? dirname(parent) : parent)
  const changes = await realpath(join(project, 'openspec', 'changes'))
  const id = key.toLowerCase()
  const change = (await readdir(changes, { withFileTypes: true }))
    .filter(({ name }) => name === id || name.startsWith(`${id}-`))
    .find((entry) => entry.isDirectory())
  if (!change) {
    return null
  }
  const folder = join(changes, change.name)
  const parts = await readdir(join(folder, 'specs'), { withFileTypes: true }).catch(() => [])
  const specs = await Promise.all(
    parts
      .filter((entry) => entry.isDirectory())
      .slice(0, MAX_DOCUMENTS)
      .map(({ name }) => documentsIn(folder, `specs/${name}/`).catch(() => []))
  )
  return { folder, names: [...(await documentsIn(folder)), ...specs.flat()] }
}

/** What agents wrote for a ticket outside its repository. Only documents in folders named after it. */
export async function getQuiboTicketDocuments({
  folder: named,
  key,
  name
}: QuiboGetTicketDocumentsArgs): Promise<QuiboTicketDocuments> {
  try {
    const [own, change] = await Promise.allSettled([
      ticketPlace(named, key),
      changePlace(named, key)
    ])
    const ticket = own.status === 'fulfilled' ? own.value : null
    const spec = change.status === 'fulfilled' ? change.value : null
    if (!ticket && !spec) {
      if (own.status === 'rejected') {
        throw own.reason
      }
      return { status: 'none' }
    }
    const names = sortTicketDocuments([
      ...(spec?.names.map((each) => `${OPENSPEC_PREFIX}${each}`) ?? []),
      ...(ticket?.names ?? [])
    ]).slice(0, MAX_DOCUMENTS)
    const wanted = names.find((known) => known === name) ?? names[0]
    const read = (each: string): ReturnType<typeof readInside> =>
      spec && each.startsWith(OPENSPEC_PREFIX)
        ? readInside(spec.folder, each.slice(OPENSPEC_PREFIX.length))
        : readInside(ticket?.folder ?? '', each)
    const state = ticket
      ? await readInside(ticket.folder, 'state.json')
          .then(({ content }) => StateSchema.parse(JSON.parse(content)))
          .catch(() => null)
      : null
    return {
      status: 'ready',
      names,
      document: wanted ? { name: wanted, ...(await read(wanted)) } : null,
      pageUrl: httpsUrl(state?.links?.decisionPage) ?? httpsUrl(state?.links?.specPage)
    }
  } catch (error) {
    return isMissing(error)
      ? { status: 'none' }
      : { status: 'unavailable', error: error instanceof Error ? error.message : String(error) }
  }
}
