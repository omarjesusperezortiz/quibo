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
