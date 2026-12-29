import type React from 'react'
import { useState } from 'react'
import { LoaderCircle, Workflow } from 'lucide-react'
import CommentMermaidBlock from '@/components/comment-markdown/CommentMermaidBlock'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type {
  QuiboTicketChanges,
  QuiboTicketDiagrams
} from '../../../../shared/quibo/ticket-changes'
import { changedAreas } from '../../../../shared/quibo/ticket-diagrams'
import { changedLines } from '../../../../shared/quibo/ticket-file-kinds'
import { DiffLineCounts } from '../right-sidebar/source-control/listing/diff-line-counts'
import type { TicketChangesState } from './use-ticket-changes'

type ReadyChanges = Extract<QuiboTicketChanges, { status: 'ready' }>
type DiagramView = 'flow' | 'before-after' | 'areas'

const MAX_AREAS = 12
const shortOid = (oid: string): string => oid.slice(0, 7)

function Areas({ files }: Pick<ReadyChanges, 'files'>): React.JSX.Element {
  const t = useTranslate()
  const areas = changedAreas(files).slice(0, MAX_AREAS)
  const most = Math.max(1, ...areas.map((area) => changedLines(area.files)))
  return (
    <ul className="flex flex-col gap-2.5">
      {areas.map((area) => (
        <li key={area.name} className="flex flex-col gap-1 text-xs">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate font-medium" title={area.name}>
              {area.name}
            </span>
            <span className="shrink-0 text-muted-foreground">
              {t('quibo.ticket.changes.fileCount', '{{count}} files', {
                count: area.files.length,
                defaultValue_one: '{{count}} file'
              })}
            </span>
            <span className="ml-auto">
              <DiffLineCounts
                added={area.files.reduce((total, file) => total + (file.added ?? 0), 0)}
                removed={area.files.reduce((total, file) => total + (file.removed ?? 0), 0)}
              />
            </span>
          </span>
          <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-muted-foreground"
              style={{ width: `${Math.max(3, (changedLines(area.files) / most) * 100)}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}

function Drawing({ source }: { source: string }): React.JSX.Element {
  return (
    <div className="overflow-x-auto text-xs scrollbar-sleek">
      <CommentMermaidBlock key={source} content={source} />
    </div>
  )
}

function origin(
  diagrams: QuiboTicketDiagrams | null,
  ready: ReadyChanges | null,
  running: boolean,
  t: Translate
): string {
  if (running) {
    return t(
      'quibo.ticket.changes.runningHint',
      'An agent is reading the diff. This can take a minute or two, and you can leave this page.'
    )
  }
  if (!diagrams) {
    return t(
      'quibo.ticket.changes.notMadeHint',
      'An agent can draw the flow, and the before and after, from the diff. It starts only when you press Make diagrams.'
    )
  }
  const commit = shortOid(diagrams.headOid)
  if (ready && ready.headOid !== diagrams.headOid) {
    return t(
      'quibo.ticket.changes.outdatedHint',
      'These diagrams are outdated. They describe commit {{old}}, and the branch is now at {{current}}.',
      { old: commit, current: shortOid(ready.headOid) }
    )
  }
  return diagrams.agentLabel
    ? t('quibo.ticket.changes.writtenBy', 'Written by {{agent}} from commit {{commit}}', {
        agent: diagrams.agentLabel,
        commit
      })
    : t('quibo.ticket.changes.writtenFrom', 'Written by an agent from commit {{commit}}', {
        commit
      })
}

/** One diagram of the change at a time. */
export function TicketDiagramCard({
  ready,
  state: { diagrams: known, running, make }
}: {
  ready: ReadyChanges | null
  state: Pick<TicketChangesState, 'diagrams' | 'running' | 'make'>
}): React.JSX.Element {
  const t = useTranslate()
  const diagrams = known?.diagrams ?? null
  const [picked, setPicked] = useState<DiagramView | null>(null)
  const views: { id: DiagramView; label: string }[] = [
    ...(diagrams
      ? [
          { id: 'flow' as const, label: t('quibo.ticket.changes.flow', 'Flow') },
          {
            id: 'before-after' as const,
            label: t('quibo.ticket.changes.beforeAfter', 'Before and after')
          }
        ]
      : []),
    ...(ready
      ? [{ id: 'areas' as const, label: t('quibo.ticket.changes.files', 'Files by area') }]
      : [])
  ]
  const view = views.find(({ id }) => id === picked)?.id ?? views[0]?.id
  const outdated = Boolean(ready && diagrams && ready.headOid !== diagrams.headOid)
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="segmented-pill"
          spacing={0.5}
          value={view}
          onValueChange={(value) => {
            const next = views.find(({ id }) => id === value)
            if (next) {
              setPicked(next.id)
            }
          }}
          aria-label={t('quibo.ticket.changes.diagram', 'Diagram')}
        >
          {views.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {ready ? (
          <Button
            size="xs"
            variant={diagrams && !outdated ? 'outline' : 'default'}
            className="ml-auto"
            disabled={running || !known}
            onClick={make}
          >
            {running ? <LoaderCircle className="animate-spin" /> : <Workflow />}
            {running
              ? t('quibo.ticket.changes.making', 'Making diagrams…')
              : diagrams
                ? t('quibo.ticket.changes.makeAgain', 'Make again')
                : t('quibo.ticket.changes.make', 'Make diagrams')}
          </Button>
        ) : null}
      </div>
      <p role={running ? 'status' : undefined} className="text-xs text-muted-foreground">
        {origin(diagrams, ready, running, t)}
        {diagrams?.partial
          ? ` ${t(
              'quibo.ticket.changes.partial',
              'The diff was too large to read whole, so these two diagrams may miss parts.'
            )}`
          : null}
      </p>
      {view === 'flow' && diagrams ? <Drawing source={diagrams.sequence} /> : null}
      {view === 'before-after' && diagrams ? <Drawing source={diagrams.beforeAfter} /> : null}
      {view === 'areas' && ready ? <Areas files={ready.files} /> : null}
    </section>
  )
}
