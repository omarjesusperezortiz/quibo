import React, { useMemo, useState } from 'react'
import { cn } from '@/lib/class-names'
import { Badge } from '@/components/ui/badge'
import { PageBackButton } from '@/components/ui/page-back-button'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { useTranslate } from '@/i18n/use-translate'
import { QuiboStatePill } from '../quibo-shell/QuiboStatePill'
import type { QuiboStateTone } from '../quibo-shell/quibo-state-tone'
import { TicketTabList, type TicketTabItem } from './TicketTabList'
import type {
  InsightsSpan,
  InsightsTrace
} from '../../../../packages/quibo/src/insights/otel-parser'

export type TicketTimelineEntry = { id: string; atMs: number; label: string }

export type TicketPageData = {
  id: string
  title: string
  status: string
  statusTone?: QuiboStateTone
  description: string
  /** A tab whose data is not known is left out. */
  sessionIds?: string[]
  timeline?: TicketTimelineEntry[]
}

type TicketTab = 'overview' | 'timeline' | 'trace'

const TABS: { id: TicketTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'trace', label: 'Trace' }
]

export type TicketPane<Id extends string> = TicketTabItem<Id> & { content: React.ReactNode }

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`
const stamp = (ms: number): string => new Date(ms).toISOString().replace('T', ' ').slice(0, 16)

function Overview({ ticket }: { ticket: TicketPageData }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="text-sm">
        <CommentMarkdown content={ticket.description} variant="document" />
      </div>
      {ticket.sessionIds ? (
        <div className="flex gap-2 text-xs text-muted-foreground">
          <span>Sessions</span>
          {ticket.sessionIds.map((id) => (
            <span key={id} className="font-mono">
              {id}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Timeline({ entries }: { entries: TicketTimelineEntry[] }): React.JSX.Element {
  if (entries.length === 0) {
    return <p className="p-6 text-sm text-muted-foreground">No activity yet.</p>
  }
  return (
    <ol className="flex flex-col gap-2 p-4">
      {entries.map((e) => (
        <li key={e.id} className="flex gap-3 text-sm">
          <span className="w-36 shrink-0 tabular-nums text-muted-foreground">{stamp(e.atMs)}</span>
          <span>{e.label}</span>
        </li>
      ))}
    </ol>
  )
}

function SpanRow({ span, trace }: { span: InsightsSpan; trace: InsightsTrace }): React.JSX.Element {
  const total = Math.max(trace.durationMs, 1)
  const left = ((span.startMs - trace.startMs) / total) * 100
  const width = Math.max((span.durationMs / total) * 100, 0.5)
  return (
    <div className="grid grid-cols-[14rem_1fr_4rem] items-center gap-3 text-xs">
      <span className="truncate font-mono">{span.name}</span>
      <div className="relative h-2 rounded-full bg-muted">
        <div
          className={cn(
            'absolute h-2 rounded-full',
            span.status === 'error' ? 'bg-destructive' : 'bg-foreground/60'
          )}
          style={{ left: `${left}%`, width: `${width}%` }}
        />
      </div>
      <span className="text-right tabular-nums text-muted-foreground">
        {seconds(span.durationMs)}
      </span>
    </div>
  )
}

function TraceView({ traces }: { traces: InsightsTrace[] }): React.JSX.Element {
  if (traces.length === 0) {
    return <p className="p-6 text-sm text-muted-foreground">No traces for this ticket yet.</p>
  }
  return (
    <div className="flex flex-col gap-5 p-4">
      {traces.map((t) => (
        <section key={t.traceId} className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-mono text-xs">{t.traceId}</span>
            <span className="tabular-nums text-muted-foreground">{seconds(t.durationMs)}</span>
            <Badge variant={t.status === 'error' ? 'destructive' : 'secondary'}>{t.status}</Badge>
          </div>
          {t.spans.map((s) => (
            <SpanRow key={s.spanId} span={s} trace={t} />
          ))}
        </section>
      ))}
    </div>
  )
}

/** A ticket's header and tabs on a whole page. */
export function TicketFullPage<Id extends string>({
  ticket,
  panes,
  selected,
  onSelect,
  onBack
}: {
  ticket: Pick<TicketPageData, 'id' | 'title' | 'status' | 'statusTone'>
  panes: readonly TicketPane<Id>[]
  selected: Id
  onSelect: (id: Id) => void
  onBack?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground">
      <header className="flex min-w-0 items-center gap-2 px-4 pt-3">
        {onBack ? (
          <PageBackButton
            label={t('quibo.ticket.back', 'Back to the ticket list')}
            onBack={onBack}
          />
        ) : null}
        <span className="shrink-0 font-mono text-xs text-muted-foreground">{ticket.id}</span>
        <h2 className="truncate text-base font-semibold" title={ticket.title}>
          {ticket.title}
        </h2>
        {ticket.statusTone ? (
          <QuiboStatePill tone={ticket.statusTone}>{ticket.status}</QuiboStatePill>
        ) : (
          <Badge variant="secondary">{ticket.status}</Badge>
        )}
      </header>
      <TicketTabList tabs={panes} selected={selected} onSelect={onSelect} />
      <div key={selected} className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        {panes.find(({ id }) => id === selected)?.content}
      </div>
    </div>
  )
}

/** The page of a ticket whose sessions and traces are known. */
export function TicketPage({
  ticket,
  traces,
  initialTab = 'overview'
}: {
  ticket: TicketPageData
  traces?: InsightsTrace[]
  initialTab?: TicketTab
}): React.JSX.Element {
  const [tab, setTab] = useState<TicketTab>(initialTab)
  const ticketTraces = useMemo(
    () =>
      (traces ?? []).filter(
        (trace) => trace.sessionId !== null && ticket.sessionIds?.includes(trace.sessionId)
      ),
    [traces, ticket.sessionIds]
  )
  const content: Record<TicketTab, React.ReactNode> = {
    overview: <Overview ticket={ticket} />,
    timeline: ticket.timeline && <Timeline entries={ticket.timeline} />,
    trace: traces && <TraceView traces={ticketTraces} />
  }
  return (
    <TicketFullPage
      ticket={ticket}
      panes={TABS.filter(({ id }) => content[id]).map((item) => ({
        ...item,
        content: content[item.id]
      }))}
      selected={tab}
      onSelect={setTab}
    />
  )
}
