import type React from 'react'
import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { QuiboChangedFile, QuiboTicketDiagrams } from '../../../../shared/quibo/ticket-changes'
import {
  changedLines,
  TICKET_FILE_KINDS,
  ticketFileKind,
  type TicketFileKind
} from '../../../../shared/quibo/ticket-file-kinds'
import { DiffLineCounts } from '../right-sidebar/source-control/listing/diff-line-counts'
import { TicketFileLines, TicketFileRow, type TicketFileReader } from './TicketFileRow'

/** Fewer files than this are listed as they are. */
const MIN_GROUPED_FILES = 9

type Place = NonNullable<QuiboTicketDiagrams['places']>[number]

/** What a person already read, until the app closes. */
const seenPlaces = new Set<string>()

function kindLabel(kind: TicketFileKind, t: Translate): string {
  switch (kind) {
    case 'code':
      return t('quibo.ticket.changes.kindCode', 'Code')
    case 'screen':
      return t('quibo.ticket.changes.kindScreen', 'Screens and styles')
    case 'text':
      return t('quibo.ticket.changes.kindText', 'Texts')
    case 'test':
      return t('quibo.ticket.changes.kindTest', 'Tests')
    case 'made':
      return t('quibo.ticket.changes.kindMade', 'Made by a tool')
  }
}

export const linesLabel = (count: number, t: Translate): string =>
  t('quibo.ticket.changes.lines', '{{count}} lines', { count, defaultValue_one: '{{count}} line' })

function Kind({
  kind,
  files,
  reader
}: {
  kind: TicketFileKind
  files: readonly QuiboChangedFile[]
  reader: TicketFileReader
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return (
    <li className="px-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full min-w-0 items-center gap-2 rounded-sm py-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight
          aria-hidden
          className={cn('size-3 shrink-0 text-muted-foreground', open && 'rotate-90')}
        />
        <span className="font-medium">{kindLabel(kind, t)}</span>
        <span className="text-muted-foreground">
          {t('quibo.ticket.changes.fileCount', '{{count}} files', {
            count: files.length,
            defaultValue_one: '{{count}} file'
          })}
        </span>
        <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
          {linesLabel(changedLines(files), t)}
        </span>
      </button>
      {open ? (
        <ul className="border-t border-border">
          {files.map((file) => (
            <TicketFileRow key={file.path} file={file} reader={reader} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

const LIST = 'divide-y divide-border rounded-md border border-border bg-card'

function Heading({ title, hint }: { title: string; hint?: string }): React.JSX.Element {
  return (
    <h3 className="text-sm font-medium">
      {title}
      {hint ? <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </h3>
  )
}

function WorthReading({
  places,
  files,
  scope,
  reader
}: {
  places: readonly Place[]
  files: readonly QuiboChangedFile[]
  /** What the reading marks belong to. */
  scope: string
  reader: TicketFileReader
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState<string | null>(null)
  const [, redraw] = useState(0)
  const keyOf = (path: string): string => `${scope} ${path}`
  const seen = (path: string): boolean => seenPlaces.has(keyOf(path))
  const mark = (path: string): void => {
    if (seen(path)) {
      seenPlaces.delete(keyOf(path))
    } else {
      seenPlaces.add(keyOf(path))
      setOpen(places.find((place) => !seen(place.path))?.path ?? null)
    }
    redraw((count) => count + 1)
  }
  return (
    <section className="flex flex-col gap-2">
      <Heading
        title={t('quibo.ticket.changes.worthReading', 'Worth reading')}
        hint={t('quibo.ticket.changes.seenCount', '{{seen}} of {{total}} seen', {
          seen: places.filter(({ path }) => seen(path)).length,
          total: places.length
        })}
      />
      <p className="text-xs text-muted-foreground">
        {t(
          'quibo.ticket.changes.worthReadingHint',
          'The agent that drew the diagrams picked these because they decide something.'
        )}
      </p>
      <ol className="flex flex-col gap-2">
        {places.map(({ path, title, detail }, index) => {
          const file = files.find((changed) => changed.path === path)
          const isOpen = open === path
          return (
            <li key={path} className="rounded-md border border-border bg-card px-3">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : path)}
                className="flex w-full min-w-0 items-center gap-3 rounded-sm py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-md text-2xs font-semibold',
                    seen(path)
                      ? 'bg-muted text-muted-foreground'
                      : 'bg-primary text-primary-foreground'
                  )}
                >
                  {seen(path) ? <Check className="size-3" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium break-words">{title}</span>
                  <span className="block text-xs break-words text-muted-foreground">{detail}</span>
                </span>
                <DiffLineCounts
                  added={file?.added ?? undefined}
                  removed={file?.removed ?? undefined}
                />
              </button>
              {isOpen ? (
                <div className="flex flex-col gap-2 pb-3">
                  <p className="font-mono text-2xs break-all text-muted-foreground">{path}</p>
                  <TicketFileLines path={path} {...reader} />
                  <Button
                    variant={seen(path) ? 'outline' : 'default'}
                    size="xs"
                    className="self-end"
                    onClick={() => mark(path)}
                  >
                    {seen(path)
                      ? t('quibo.ticket.changes.notSeen', 'Not seen yet')
                      : places.some((place) => place.path !== path && !seen(place.path))
                        ? t('quibo.ticket.changes.seenNext', 'Seen, next')
                        : t('quibo.ticket.changes.seen', 'Seen')}
                  </Button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** Every changed file, with the ones that decide something first. */
export function TicketFiles({
  files,
  places,
  scope,
  reader
}: {
  files: readonly QuiboChangedFile[]
  places: readonly Place[]
  scope: string
  reader: TicketFileReader
}): React.JSX.Element {
  const t = useTranslate()
  // A later commit can drop a file the agent pointed at.
  const shown = places.filter(({ path }) => files.some((file) => file.path === path))
  const rest = files.filter(({ path }) => !shown.some((place) => place.path === path))
  const kinds = TICKET_FILE_KINDS.map((kind) => ({
    kind,
    files: rest.filter(({ path }) => ticketFileKind(path) === kind)
  })).filter((group) => group.files.length > 0)
  return (
    <>
      {shown.length > 0 ? (
        <WorthReading places={shown} files={files} scope={scope} reader={reader} />
      ) : null}
      {rest.length > 0 ? (
        <section className="flex flex-col gap-2">
          <Heading
            title={
              shown.length > 0
                ? t('quibo.ticket.changes.rest', 'The rest')
                : t('quibo.ticket.changes.changedFiles', 'Files')
            }
            hint={linesLabel(changedLines(rest), t)}
          />
          <ul className={LIST}>
            {rest.length < MIN_GROUPED_FILES
              ? rest.map((file) => <TicketFileRow key={file.path} file={file} reader={reader} />)
              : kinds.map((group) => <Kind key={group.kind} {...group} reader={reader} />)}
          </ul>
        </section>
      ) : null}
    </>
  )
}
