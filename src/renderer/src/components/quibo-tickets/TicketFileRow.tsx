import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  QuiboChangedFile,
  QuiboTicketFilePatch
} from '../../../../shared/quibo/ticket-changes'
import { ticketPatchLines, type TicketPatchLine } from '../../../../shared/quibo/ticket-file-kinds'
import { DiffLineCounts } from '../right-sidebar/source-control/listing/diff-line-counts'

const MAX_LINES = 1500

export type TicketFileReader = {
  readPatch: (path: string) => Promise<QuiboTicketFilePatch>
  /** Changes with the commit, so an open file is read again. */
  headOid: string
  prUrl: string | null
  onOpenUrl: (url: string) => void
}

function PatchLine({ line }: { line: TicketPatchLine }): React.JSX.Element {
  const t = useTranslate()
  if (line.kind === 'from') {
    return (
      <div className="border-y border-border bg-muted/40 px-3 py-0.5 text-muted-foreground first:border-t-0">
        {t('quibo.ticket.changes.fromLine', 'From line {{line}}', { line: line.line })}
      </div>
    )
  }
  return (
    <div
      className={cn(
        'flex',
        line.kind === 'add' && 'bg-[var(--diff-added-background)]',
        line.kind === 'del' && 'bg-[var(--diff-removed-background)]'
      )}
    >
      <span
        aria-hidden
        className="w-10 shrink-0 pr-2 text-right text-muted-foreground select-none tabular-nums"
      >
        {line.line}
      </span>
      <span className="w-4 shrink-0 select-none">
        {line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ''}
      </span>
      <span className="min-w-0 flex-1 pr-3 wrap-anywhere whitespace-pre-wrap">
        {line.text || ' '}
      </span>
    </div>
  )
}

/** The changed lines of one file, read when it is opened. */
export function TicketFileLines({
  path,
  readPatch,
  headOid,
  prUrl,
  onOpenUrl
}: { path: string } & TicketFileReader): React.JSX.Element {
  const t = useTranslate()
  const [read, setRead] = useState<QuiboTicketFilePatch | null>(null)
  useEffect(() => {
    let current = true
    void readPatch(path).then((next) => current && setRead(next))
    return () => {
      current = false
    }
  }, [path, readPatch, headOid])
  const lines = useMemo(
    () =>
      ticketPatchLines((read?.status === 'ready' && read.patch) || '').map((line, index) => ({
        id: index,
        line
      })),
    [read]
  )
  const note =
    read?.status === 'needs-update'
      ? t('quibo.ticket.changes.linesNeedUpdate', 'Update Quibo on that computer to see the lines.')
      : read?.status === 'unavailable'
        ? read.error
        : lines.length === 0
          ? t('quibo.ticket.changes.noLines', 'There are no lines to show for this file.')
          : lines.length > MAX_LINES
            ? t('quibo.ticket.changes.moreLines', 'Only the first {{count}} lines are shown.', {
                count: MAX_LINES
              })
            : null
  return (
    <div className="flex flex-col gap-2 pb-2">
      {!read ? (
        <DelayedLoadingStatus
          label={t('quibo.ticket.changes.readingLines', 'Reading the lines…')}
        />
      ) : lines.length > 0 ? (
        <div
          role="region"
          aria-label={t('quibo.ticket.changes.linesOf', 'What changed in {{path}}', { path })}
          className="overflow-hidden rounded-md border border-border bg-background font-mono text-2xs leading-relaxed"
        >
          {lines.slice(0, MAX_LINES).map(({ id, line }) => (
            <PatchLine key={id} line={line} />
          ))}
        </div>
      ) : null}
      {read && (note || prUrl) ? (
        <div className="flex flex-wrap items-center gap-2 text-2xs text-muted-foreground">
          {note ? <span className="min-w-0 wrap-anywhere">{note}</span> : null}
          {prUrl ? (
            <Button variant="link" size="inlineText" onClick={() => onOpenUrl(`${prUrl}/files`)}>
              {t('quibo.ticket.changes.onGitHub', 'See it on GitHub')}
              <ExternalLink />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function TicketFileRow({
  file,
  reader
}: {
  file: QuiboChangedFile
  reader: TicketFileReader
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const cut = file.path.lastIndexOf('/') + 1
  return (
    <li className="px-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full min-w-0 items-center gap-2 rounded-sm py-1.5 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight
          aria-hidden
          className={cn('size-3 shrink-0 text-muted-foreground', open && 'rotate-90')}
        />
        <span className="min-w-0 flex-1 truncate" title={file.path}>
          <span className="font-medium">{file.path.slice(cut)}</span>{' '}
          <span className="text-muted-foreground">
            {file.path.slice(0, cut).replace(/\/$/, '')}
          </span>
        </span>
        <DiffLineCounts added={file.added ?? undefined} removed={file.removed ?? undefined} />
      </button>
      {open ? <TicketFileLines path={file.path} {...reader} /> : null}
    </li>
  )
}
