import type React from 'react'
import { useState } from 'react'
import { Cloud, Monitor, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import { entryConversation } from './quibo-conversations'
import type { QuiboPipelineComputer } from './quibo-pipeline-computers'
import {
  isCloudEntry,
  type QuiboSessionEntry,
  type QuiboSessionList,
  type QuiboSessionTabId
} from './quibo-session-list'
import type { QuiboComputerOption } from './quibo-shell-types'
import { QuiboAgentsNote } from './QuiboAgentsSection'
import { QuiboSessionRow } from './QuiboSessionRow'

export type QuiboSessionActions = {
  onOpenSession: (id: string) => void
  onOpenCloudSession: (session: QuiboCloudSession) => void
  onTeleport: (session: QuiboCloudSession, computer: QuiboComputerOption) => void
}

const PREVIEW_COUNT = 30
const TABS: readonly QuiboSessionTabId[] = ['open', 'needs-you', 'finished']

function readProblem(computer: QuiboPipelineComputer): 'loading' | 'unread' | null {
  if (computer.state === 'loading') {
    return 'loading'
  }
  const unread = computer.snapshot?.unread ?? []
  return computer.state === 'offline' || unread.includes('claims') || unread.includes('tickets')
    ? 'unread'
    : null
}

function SessionSection({
  testId,
  icon: Icon,
  title,
  note,
  empty,
  entries,
  computers,
  onOpen
}: {
  testId: string
  icon: LucideIcon
  title: string
  note?: string
  empty?: string
  entries: readonly QuiboSessionEntry[]
  computers: readonly QuiboPipelineComputer[]
  onOpen: (key: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [showAll, setShowAll] = useState(false)
  if (entries.length === 0 && !empty) {
    return null
  }
  const shown = showAll ? entries : entries.slice(0, PREVIEW_COUNT)
  const hiddenCount = entries.length - shown.length
  return (
    <section
      data-testid={testId}
      aria-label={title}
      className="flex min-w-0 flex-col rounded-lg border border-border bg-card px-3.5 py-3"
    >
      <header className="mb-1 flex min-w-0 items-center gap-2">
        <Icon aria-hidden className="size-4 shrink-0" />
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs text-muted-foreground tabular-nums">{entries.length}</span>
        {note ? (
          <span className="ml-auto truncate text-xs text-muted-foreground">{note}</span>
        ) : null}
      </header>
      {entries.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul>
          {shown.map((entry) => (
            <QuiboSessionRow
              key={entry.key}
              conversation={entryConversation(entry, computers, t)}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
      {hiddenCount > 0 ? (
        <Button variant="ghost" size="xs" className="self-start" onClick={() => setShowAll(true)}>
          {t('quibo.shell.cloud.showMore', 'Show {{count}} more', { count: hiddenCount })}
        </Button>
      ) : null}
    </section>
  )
}

const sessionsOfTab = (list: QuiboSessionList, tab: QuiboSessionTabId): QuiboSessionEntry[] =>
  ({ open: list.open, 'needs-you': list.needsYou, finished: list.finished })[tab]

export function QuiboSessionTabs({
  list,
  tab,
  onChange
}: {
  list: QuiboSessionList
  tab: QuiboSessionTabId
  onChange: (tab: QuiboSessionTabId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const labels: Record<QuiboSessionTabId, string> = {
    open: t('quibo.shell.ticketFilter.open', 'Open'),
    'needs-you': t('quibo.shell.sessions.needYou', 'Need you'),
    finished: t('quibo.shell.ticketFilter.finished', 'Finished')
  }
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={tab}
      aria-label={t('quibo.shell.sessions.filter', 'Filter sessions')}
      onValueChange={(value) => {
        const next = TABS.find((id) => id === value)
        if (next) {
          onChange(next)
        }
      }}
    >
      {TABS.map((id) => (
        <ToggleGroupItem key={id} value={id}>
          {labels[id]}
          <span className="text-muted-foreground tabular-nums">
            {sessionsOfTab(list, id).length}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** The organisation's sessions by where they run. */
export function QuiboSessions({
  list,
  tab,
  computers,
  finishedUnread,
  onOpen
}: {
  list: QuiboSessionList
  tab: QuiboSessionTabId
  /** The engines asked about the selected organisation. */
  computers: readonly QuiboPipelineComputer[]
  /** Why the computers' finished sessions are not all here. */
  finishedUnread: 'loading' | 'needs-update' | null
  onOpen: (key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const unread = computers.filter((computer) => readProblem(computer) === 'unread')
  const loading = computers.some((computer) => readProblem(computer) === 'loading')
  const entries = sessionsOfTab(list, tab)
  const none = loading
    ? t('quibo.shell.agents.ticketsLoading', 'Reading tickets…')
    : t('quibo.shell.sessions.none', 'None right now.')
  const finished = tab === 'finished' ? finishedUnread : null
  const shared = { computers, onOpen }
  return (
    <>
      {unread.length > 0 ? (
        <QuiboAgentsNote warning>
          {t(
            'quibo.shell.agents.ticketsUnread',
            'Could not read the engine’s tickets on {{computers}}. Its agents may be missing here.',
            { computers: unread.map(({ name }) => name).join(', ') }
          )}
        </QuiboAgentsNote>
      ) : null}
      <SessionSection
        key={`cloud:${tab}`}
        testId="quibo-sessions-cloud"
        icon={Cloud}
        title={t('quibo.shell.sessions.inCloud', 'In Claude cloud')}
        note={t('quibo.shell.sessions.cloudNote', 'Uses none of your CPU')}
        empty={none}
        entries={entries.filter(isCloudEntry)}
        {...shared}
      />
      <SessionSection
        key={`local:${tab}`}
        testId="quibo-sessions-local"
        icon={Monitor}
        title={t('quibo.shell.sessions.onComputers', 'On your computers')}
        note={computers.map(({ name }) => name).join(' · ')}
        empty={
          finished === 'needs-update'
            ? t(
                'quibo.shell.sessions.finishedNeedsUpdate',
                'Update Quibo’s engine to also see the finished sessions of your computers.'
              )
            : finished === 'loading'
              ? t('quibo.shell.sessions.reading', 'Reading sessions…')
              : none
        }
        entries={entries.filter((entry) => !isCloudEntry(entry))}
        {...shared}
      />
      {tab === 'open' ? (
        <SessionSection
          testId="quibo-sessions-idle"
          icon={Monitor}
          title={t('quibo.shell.sessions.idle', 'No agent running')}
          entries={list.idle}
          {...shared}
        />
      ) : null}
    </>
  )
}
