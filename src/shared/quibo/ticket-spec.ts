import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const QuiboTicketSpecSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ready'),
      path: z.string(),
      content: z.string(),
      headOid: z.string(),
      /** Null when only this computer has the file. */
      url: z.string().nullable()
    }),
    z.object({ status: z.literal('none') }),
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)

/** The documents of a ticket in the folder another tool keeps for it on one computer. */
export const QuiboTicketDocumentsSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ready'),
      /** Every document, the likeliest spec first. */
      names: z.array(z.string()),
      /** The one that was asked for, else the first. Null when the folder has none. */
      document: z
        .object({ name: z.string(), content: z.string(), modifiedAt: z.string() })
        .nullable(),
      /** The page where a person reads and decides, when the tool made one. */
      pageUrl: z.string().nullable()
    }),
    /** This computer does not have the folder. */
    z.object({ status: z.literal('none') }),
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)

export type QuiboTicketDocuments = z.infer<typeof QuiboTicketDocumentsSchema>
export type QuiboTicketSpec = z.infer<typeof QuiboTicketSpecSchema>

/** A path inside the repository, so a ticket's text can never name a file outside it. */
export function isRepositoryPath(path: string): boolean {
  return (
    /^[^/\\:\0][^\\:\0]*$/.test(path) &&
    path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
  )
}

const DOCUMENT = /\.(html?|mdx?|txt)$/i
const KINDS = ['spec', 'plan', 'brief', 'adr', 'rfc', 'prd', 'design', 'research']
const WORD = new RegExp(`(?:^|[^a-z])(${KINDS.join('|')})(?:s|ification)?(?=[^a-z]|$)`, 'i')

/** The document an agent wrote for a person to approve, among the files of a change. */
export function findSpecFile(paths: readonly string[]): string | null {
  const ranked = paths.flatMap((path) => {
    const kind = DOCUMENT.test(path) ? WORD.exec(path.replace(DOCUMENT, ''))?.[1] : undefined
    if (!kind || !isRepositoryPath(path)) {
      return []
    }
    // A page to try says more than the text beside it.
    const page = /\.html?$/i.test(path) ? 0 : KINDS.length
    return [{ path, rank: page + KINDS.indexOf(kind.toLowerCase()) }]
  })
  return ranked.toSorted((a, b) => a.rank - b.rank)[0]?.path ?? null
}

export const TICKET_KEY = /^[A-Z][A-Z0-9]*-\d+$/

/** The ticket's own folder, as the sync from the other tool wrote it in the ticket's text. */
export function ticketFolder(body: string, key: string): string | null {
  if (!TICKET_KEY.test(key)) {
    return null
  }
  const named = new RegExp(`^(?:herdr: |- )((?:/[^/\\n\0]+)*/${key})(?:/[^\\n\0]*)?$`, 'm').exec(
    body
  )?.[1]
  return named && !named.split('/').includes('..') ? named : null
}

const DOCUMENT_KINDS = [
  /(^|[^a-z])spec(ification)?s?([^a-z]|$)/i,
  /spec/i,
  /plan|design|adr/i,
  /decision/i
]

/** The likeliest spec first. A brief is what an agent was asked, so it comes after the answers. */
export function sortTicketDocuments(names: readonly string[]): string[] {
  const rank = (name: string): number => {
    const file = name.slice(name.lastIndexOf('/') + 1)
    const kind = DOCUMENT_KINDS.findIndex((words) => words.test(file))
    return (
      (kind === -1 ? DOCUMENT_KINDS.length : kind) +
      (name.includes('/') ? DOCUMENT_KINDS.length + 1 : 0)
    )
  }
  return names.toSorted((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}
