import { OPENSPEC_PREFIX, type QuiboTicketSpec } from '../../../../shared/quibo/ticket-spec'
import type { QuiboShownDocuments } from './use-quibo-ticket-documents'

export type QuiboShownSpec =
  | {
      status: 'ready'
      path: string
      content: string
      /** The commit it was read from, or when the file was last changed. */
      version: { commit: string } | { modifiedAt: string }
      url: string | null
    }
  /** The ticket names a page elsewhere. */
  | { status: 'link'; url: string }
  /** The folder with its documents is not on the computer that was asked. */
  | { status: 'elsewhere'; folder: string; computerName: string }
  | Extract<QuiboTicketSpec, { status: 'needs-update' | 'unavailable' }>

export type QuiboSpecChoice = {
  spec: QuiboShownSpec
  /** The documents a person can switch between; `null` is the one in the repository. */
  choices: { name: string | null; label: string }[]
  selected: string | null
  onSelect: (name: string | null) => void
  pageUrl: string | null
}

const fileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

function fromDocuments({ read, folder, computerName }: QuiboShownDocuments): QuiboShownSpec | null {
  if (read.status === 'none') {
    return { status: 'elsewhere', folder, computerName }
  }
  if (read.status !== 'ready') {
    return read
  }
  const { document, pageUrl } = read
  if (document) {
    const { name, content, modifiedAt } = document
    return { status: 'ready', path: name, content, version: { modifiedAt }, url: null }
  }
  return pageUrl ? { status: 'link', url: pageUrl } : null
}

/** The committed spec first, then what the ticket's own folder holds. */
export function shownSpec(
  committed: QuiboShownSpec | null,
  documents: QuiboShownDocuments | null
): QuiboSpecChoice | null {
  const picked = documents?.picked ?? null
  const kept = documents?.read.status === 'ready' ? documents.read : null
  const useful = committed?.status === 'ready' || committed?.status === 'link'
  const spec =
    committed && picked === null && (useful || !kept)
      ? committed
      : ((documents && fromDocuments(documents)) ?? committed)
  if (!spec) {
    return null
  }
  const names = kept?.names ?? []
  return {
    spec,
    choices: [
      ...(useful
        ? [
            {
              name: null,
              label: committed.status === 'ready' ? fileName(committed.path) : committed.url
            }
          ]
        : []),
      ...names.map((name) => ({ name, label: name.replace(OPENSPEC_PREFIX, '') }))
    ],
    selected: spec === committed ? null : (kept?.document?.name ?? null),
    onSelect: (name) => documents?.pick(name),
    pageUrl: kept?.pageUrl ?? null
  }
}
